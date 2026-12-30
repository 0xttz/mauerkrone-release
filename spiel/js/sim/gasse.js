// Leute im Dorf unterwegs: einmal je Takt nach Arbeit und Volk, vor dem Heer (world.tick). Nur Zivilisten (u.u === 'civ'), kein Zufall, Soldaten werden höchstens als Hindernis gelesen.
import { hatTuer } from '../data/tageslauf.js';
import { kacheln } from './baumfall.js';
import { FEUER_ORDEN } from '../data/spots/burg.js';
import { bankKacheln, sitztAufBank } from './viertel.js';
import { BLD } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { SPOTS } from '../data/spots/index.js';
import { feastTable } from '../core/feast-table.js';
import { landen, seg, setAnim, slide } from './move.js';
import { haelt, halte, torwege, vorEngstelle } from './torweg.js';
import { hyp } from './unit.js';
import { gehalten, ladeplatz } from './fuhre.js';
import { gelagert } from './gewerk.js';
import { ausDerBahn } from './ausweichen.js';
import { HECK, NASE, begegnen, imKarren, pq, steht as haltGemacht, wagenBelegen, wagenDa, wartetBeimWenden, zurueck } from './karren.js';

const { abs, ceil, max, min, sign, sqrt } = Math;

// ---------- Es wird gebaut ----------
// Steht jemand im neuen Grundriss, tritt er zu Fuß heraus, statt versetzt zu werden: Die Baustelle hat noch keine Wand. false = nicht zuständig (Truppen, Kartenaufbau vor dem ersten Takt)
export function verdraengt(w, u, n) { if (u.u !== 'civ' || w.t < 3) return false; u.path = null; u.raus = n; u.wait = max(u.wait, w.t + 2); return true; } // warten: sonst täte er im selben Takt noch seinen eigenen Schritt dazu und spränge

// Auf den Kacheln x0..x1, z0..z1 (ohne die letzte) ist etwas Neues entstanden: Wer dort entlang wollte, sucht im nächsten Takt neu, statt bis vor die Wand zu laufen. Sein Ziel steht weiter in u.q. nur: Menge der Kacheln, wenn nicht das ganze Rechteck gemeint ist. weit: so viele Kacheln voraus kümmert es ihn
export function verbaut(w, x0, z0, x1, z1, nur, weit = 1e9) {
  const S = w.nav.S, N = w.N, solid = w.nav.solid, R = 0.3, drin = (x, z) => x >= x0 && z >= z0 && x < x1 && z < z1 && solid[w.idx(x, z)] === 1;
  for (const u of w.units) {
    if (u.u !== 'civ' || u.hp <= 0 || (weit < 1e9 && (u.kind === 'oxcart' || abs(u.x - x0) > weit || abs(u.z - z0) > weit))) continue;
    if (u.q?.length) { // Ein Platz unter freiem Himmel, der jetzt in der Wand läge, ist vergeben
      const weg = s => s[0] === 'in' && !s[5] && drin(s[1], s[2]);
      if (u.q.some(weg)) { if (u.job) u.q = u.q.filter(s => !weg(s)); else { u.q = []; u.path = null; } }
    }
    if (!u.path) continue;
    let x = u.x, z = u.z;
    for (let k = u.pi; k < u.path.length; k++) {
      const n = u.path[k]; if (n >= S) break; const X = n % N + 0.5, Z = ((n / N) | 0) + 0.5;
      if (max(x, X) > x0 - R && Math.min(x, X) < x1 + R && max(z, Z) > z0 - R && Math.min(z, Z) < z1 + R) {
        const m = ceil(max(abs(X - x), abs(Z - z)) * 3) || 1; let trifft = false;
        for (let i = 0; i <= m && !trifft; i++) { const a = x + (X - x) * i / m, c = z + (Z - z) * i / m; trifft = a > x0 - R && a < x1 + R && c > z0 - R && c < z1 + R && (!nur || nur.has(w.idx(a, c))); }
        if (trifft) { u.path = null; break; }
      }
      x = X; z = Z;
    }
  }
}

// Dasselbe für einen Zug Mauer: setWall() setzt jeden, der auf der Kachel steht, daneben. Leute treten statt dessen selbst zur Seite
export function ummauert(w, pts, setze) {
  const K = new Set(pts.map(([x, z]) => z * w.N + x)), da = []; for (const u of w.units) if (u.u === 'civ' && !u.up && u.hp > 0 && K.has(w.idx(u.x, u.z))) da.push([u, u.x, u.z, u.y]);
  setze(); let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; for (const [x, z] of pts) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = max(x1, x); z1 = max(z1, z); }
  for (const [u, x, z, y] of da) if (w.nav.solid[w.idx(x, z)] === 1 && w.t >= 3) { u.x = x; u.z = z; u.y = y; const n = w.nav.nearest(x, z, u.pl); if (n >= 0) verdraengt(w, u, n); }
  if (w.t) verbaut(w, x0, z0, x1 + 1, z1 + 1, K);
}

function heraus(w, u) {
  if (u.path || u.up || u.inside || u.inb) { u.raus = -1; return; } // etwas Dringenderes, und wer einen Weg hat, findet von selbst hinaus
  const N = w.N; if (w.nav.solid[u.raus] !== 0) { const n = w.nav.nearest(u.x, u.z, u.pl); if (n < 0) { u.raus = -1; return; } u.raus = n; }
  if (slide(w, u, u.raus % N + 0.5 + u.off, ((u.raus / N) | 0) + 0.5 + u.of2, 1.9, undefined, u.carry ? 'carry' : 'walk')) { u.raus = -1; abseits(w, u); } else u.wait = max(u.wait, w.t + 2); // so lange ruht, was er vorhatte
}

// Zum Schwatzen, Zuschauen und Würfeln stellt sich niemand mitten auf einen ausgetretenen Weg. t = Kachel, q = Ort aus musse.js
const AMRAND = new Set(['tuer', 'anger', 'neubau', 'laube', 'hof', 'werk', 'holz']);
// Und wer vor Kapelle oder Kirche kniet, lässt den Gang zur Tür frei: Dort gehen den ganzen Tag Leute aus und ein
export const gang = (w, b, t) => { if (!b) return false; const [x, z] = w.door(b), X = t % w.N, Z = (t / w.N) | 0; return x > b.x && x < b.x + b.w ? X === (x | 0) : Z === (z | 0); };
export const imWeg = (w, q, t) => (AMRAND.has(q.art) ? w.trail[t] > 60 : q.art === 'andacht' && gang(w, w.bld(q.b), t));

// ---------- Was gerade im Weg steht ----------
// Für die Wegsuche (nav.voll): Kacheln, auf denen jemand steht und etwas tut, die Festtafel vor der Hauptburg und gefällte Bäume. Nach jedem Takt neu, auch nach dem Laden (world.gridBuild)
export const TAFEL = 9, WARE = 4, GAST = 3; // GAST: die Reihe beiderseits der Tafel, in der die Gäste stehen und trinken. Hinein geht man nur zum eigenen Platz, sonst außen herum
const tafel = (w, p) => { const t = p?.feast?.end > w.t ? feastTable(w, p) : null; if (!t) return null; const quer = t.rot & 1, x = Math.round(t.x - (quer ? 0.5 : 2)), z = Math.round(t.z - (quer ? 2 : 0.5)); return [x, z, x + (quer ? 1 : 4), z + (quer ? 4 : 1)]; };
// Orden und Danzig haben keinen Hof, ihr Feuer brennt offen vor der Tür: Dorfleute gehen darum herum
const OFFEN = new Set(['orden', 'danzig']), GLUT = 0.35;
export function feuerKacheln(w, p) {
  const k = p && OFFEN.has(p.bauweise) && w.bld(p.keep); if (!k || k.prog < 1) return []; const [x, z] = w.toWorld(k, ...FEUER_ORDEN), L = new Set(); for (const a of [-GLUT, GLUT]) for (const c of [-GLUT, GLUT]) if (w.inside(x + a, z + c, 1)) L.add(w.idx(x + a, z + c)); return L;
}
// Die Festtafel und die Reihe ringsum, in der die Gäste stehen
export function tafelKacheln(w, p) { const T = tafel(w, p), L = new Set(); if (T) for (let z = T[1] - 1; z <= T[3]; z++) for (let x = T[0] - 1; x <= T[2]; x++) if (w.inside(x + 0.5, z + 0.5, 1)) L.add(z * w.N + x); return L; }
// Steht er an der Tafel? Auch wer gerade an seinen Platz tritt oder zwischen zwei Gesten einen Takt lang nichts vorhat, braucht den Raum schon
export const tafelgast = u => u.u === 'civ' && !u.job && !u.path && !u.inside && !u.up && (u.q?.length ? u.q.some(o => o[4] === -50 && o[6] === 'festmahl') : true);
const KA = []; // alle Karren, einmal je Durchgang gesammelt, denn die meisten Figuren sind keiner
export function belege(w) {
  const { voll, belegt } = w.nav; for (const i of belegt) voll[i] = 0; belegt.length = 0;
  KA.length = 0; for (const u of w.units) {
    if (u.kind === 'oxcart') KA.push(u); if (u.u !== 'civ' || u.path || u.inside || u.up || u.hp <= 0) continue; const o = u.q?.[0]?.[0]; if (o !== 'do' && o !== 'weile') continue;
    const i = w.idx(u.x, u.z); if (!voll[i]) belegt.push(i); voll[i] = min(2, voll[i] + 1); if (o === 'do') continue;
    const V = gelagert(u); if (V) for (const j of [w.idx(V.x, V.z), w.idx(V.x + Math.sin(V.a) * 0.3, V.z + Math.cos(V.a) * 0.3)]) { if (!voll[j]) belegt.push(j); voll[j] = max(voll[j], WARE); } // um ihn und seine Ware geht und fährt man herum
  }
  let fkKey = (w._bver || 0) * 1000003 + (w.nav.stand || 0) * 97;
  for (let i = 0; i < w.pl.length; i++) fkKey += (w.pl[i].bver || 0) * (i + 3);
  if (w._fkVer !== fkKey) {
    w._fkVer = fkKey;
    const fc = w._fkCache ||= []; fc.length = 0;
    for (let i = 0; i < w.pl.length; i++) {
      for (const idx of feuerKacheln(w, w.pl[i])) fc.push(idx);
    }
  }
  const fk = w._fkCache; for (let k = 0; k < fk.length; k++) { const i = fk[k]; if (!voll[i]) belegt.push(i); voll[i] = TAFEL; }
  for (const i of bankKacheln(w)) { if (!voll[i]) belegt.push(i); voll[i] = TAFEL; }
  for (const p of w.pl) { const T = tafel(w, p); if (T) { for (let z = T[1]; z < T[3]; z++) for (let x = T[0]; x < T[2]; x++) { const i = z * w.N + x; if (!voll[i]) belegt.push(i); voll[i] = TAFEL; }
    const quer = T[2] - T[0] < 2, r = (a, b) => (quer ? (T[1] + a) * w.N + (b ? T[2] : T[0] - 1) : (b ? T[3] : T[1] - 1) * w.N + T[0] + a); for (let a = 0; a < 4; a++) for (const b of [0, 1]) { const i = r(a, b); if (!voll[i]) belegt.push(i); voll[i] = max(voll[i], GAST); } } }
  kacheln(w, i => { if (!voll[i]) belegt.push(i); voll[i] = TAFEL; });
  wagenBelegen(w, KA);
}

// ---------- Warten ----------
// Wer keinen Weg findet oder vor einem vollen Lager steht, wartet dort, wo man ihn sieht: Ist der Fleck schon besetzt, geht er zwei Schritte weiter. Erst nah, dann in weiterem Kreis, jeder beginnt mit einer anderen Richtung
const WARTET = new Set(['go', 'put', 'take', 'near']), PLATZ = 0.5;
const frei = (w, u, x, z) => { if (!w.inside(x, z, 2)) return false; const i = w.idx(x, z); return w.nav.pass(i, u.pl) && w.nav.voll[i] !== TAFEL; };
export const SITZT = new Set(['sit', 'sitzbrot', 'sitzkrug', 'sitzred', 'sitzhorch', 'sitzwarm', 'sitzklatsch', 'sew', 'pray', 'sleep']), sitzt = q => (SITZT.has(q.q?.[0]?.[1]) ? 1 : 0), steht = q => !q.path && !q.inside && !q.under && !q.up;
// Wer an keinen Platz gebunden ist, kann rücken: Wartende, wer plaudert, wo er gerade steht, und wer unter freiem Himmel Muße hat, denn die Plätze zweier Häuser liegen manchmal aufeinander
const locker = (w, q) => { const o = q.q?.[0]; return q.u === 'civ' && q.kind !== 'oxcart' && !q.path && !q.inb && !q.inside && !q.up && !q.siteJob && !!o && (q.wait > w.t ? WARTET.has(o[0]) : o[0] === 'do' && (!(q.pauseT > w.t) || q.pause === 'plausch') && (o[6] === undefined ? !q.job || q.q.length === 1 && (o[1] === 'idle' || o[1] === 'talk') : o[6] !== 'festmahl' && o[6] !== 'murren')) && !(SITZT.has(o[1]) && sitztAufBank(w, q)); }; // auf einer Bank sitzt man dicht beieinander, da rückt keiner
const LADEN = []; // wo gerade ein Fuhrmann lädt, jeden Takt neu
// Wie w.some(), aber erst der Abstand, dann die Frage: Hier wird in jedem Takt für jeden Stehenden gefragt, und fast nie ist einer nah genug
function neben(w, x, z, r, f) { const g = w.gs, W = w.gw, a = max(0, ((x - r) / g) | 0), b = min(W - 1, ((x + r) / g) | 0), c = max(0, ((z - r) / g) | 0), d = min(W - 1, ((z + r) / g) | 0), r2 = r * r; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const L = w.grid[j * W + i]; for (let k = 0; k < L.length; k++) { const q = L[k], X = q.x - x, Z = q.z - z; if (X * X + Z * Z <= r2 && q.hp > 0 && f(q)) return true; } } return false; }
// Kacheln vor den Haustüren ringsum: Dorthin tritt niemand beiseite
const schwellen = (w, u) => { const T = w._schwellen ||= new Set(); T.clear(); for (const b of w.blds) if (abs(b.cx - u.x) < b.w / 2 + 4 && abs(b.cz - u.z) < b.d / 2 + 4 && BLD[b.t].walk === 'block') T.add(w.idx(...w.door(b))); return T; };
function abseits(w, u) {
  const laedt = (x, z) => LADEN.some(M => hyp(M.x - x, M.z - z) < 0.75) || imKarren(x, z); // wer herumsteht, wo ein Karren lädt, hält oder gleich fährt, geht aus dem Weg
  // Auf dem letzten Schritt zum eigenen Platz hat der Nachbar keinen Pfad
  // mehr. Wer schon wartet, würde ihm quer auf den nächsten Sitz ausweichen.
  const o = u.q?.[0], kommt = q => o?.[4] && o[6] !== undefined && q.q?.[0]?.[0] === 'in' && q.q[1]?.[0] === 'do' && q.q[1][4] === o[4] && q.q[1][5] !== o[5];
  if (!laedt(u.x, u.z) && !neben(w, u.x, u.z, PLATZ - 0.06, q => q !== u && !kommt(q) && (steht(q) ? (sitzt(u) ? sitzt(q) && (!locker(w, q) || q.id < u.id) : !locker(w, q) || sitzt(q) || q.id < u.id) : q.path && harrt(q) && q.wz > 10))) return; // wer sitzt, bleibt, auch wenn einer an ihm vorbeigeht oder der Priester neben ihm steht. Sonst bleibt die kleinere Nummer, sonst wichen beide. Ist eine Schlange bis hierher gewachsen, macht er ihr Platz
  const y = w.hAt(u.x, u.z), T = schwellen(w, u);
  for (let k = 0; k < 48; k++) {
    const r = 0.55 + 0.3 * (k >> 3), a = u.id * 2.4 + (k & 7) * 0.7854, x = u.x + Math.sin(a) * r, z = u.z + Math.cos(a) * r;
    if (!frei(w, u, x, z) || !frei(w, u, (x + u.x) / 2, (z + u.z) / 2) || w.occ[w.idx(x, z)] !== w.occ[w.idx(u.x, u.z)] || abs(w.hAt(x, z) - y) > 0.5) continue;
    if (T.has(w.idx(x, z)) || laedt(x, z) || w.some(x, z, PLATZ, q => q !== u && (steht(q) || harrt(q))) || w.some(x, z, 2.4, q => q.raus === -2 && q !== u && abs(q.tx - x) + abs(q.tz - z) < PLATZ)) continue;
    u.tx = x; u.tz = z; u.raus = -2; return;
  }
  const P = nebenan(w, u, 0.9, -9, -9, 0); if (P) { [u.tx, u.tz] = P; u.raus = -2; } // kein Platz im selben Hof: dann davor
}
function beiseite(w, u) {
  if (u.path || u.up || u.inside || u.inb || !frei(w, u, u.tx, u.tz)) { u.raus = -1; return; }
  if (slide(w, u, u.tx, u.tz, u.wz || hinein(u) ? 1.5 : 0.9, undefined, u.carry ? 'carry' : 'walk')) { u.raus = -1; setAnim(w, u, 'idle'); } else u.wait = max(u.wait, w.t + 2);
}

// ---------- Arbeitsplätze ----------
// Welcher der Plätze sp eines Betriebs ist frei, angefangen bei i? Belegt ist, wo ein anderer aus demselben Betrieb steht oder als Nächstes hinwill. Sind alle vergeben, bleibt es bei i. Ohne Würfel
export function freierPlatz(w, b, u, sp, i) {
  for (let k = 0; k < sp.length; k++) {
    const j = (i + k) % sp.length, [x, z] = w.toWorld(b, sp[j][0], sp[j][1]);
    if (!b.ws.some(id => { const q = id !== u.id && w.unit(id); return q && ((q.inb === b.id && hyp(q.x - x, q.z - z) < 0.36 && q.q?.[0]?.[0] === 'do') || q.q?.some(o => o[0] === 'in' && hyp(o[1] - x, o[2] - z) < 0.36)); })) return j;
  }
  return i;
}

// Eine Herde verteilt sich: Das Ziel (a.tx, a.tz) von Tier a rückt dorthin, wo die anderen am weitesten weg sind und nicht hinwollen. r = Gatter [x0, z0, x1, z1]. Kein zusätzlicher Wurf, die Ausweichpunkte ergeben sich aus dem gewürfelten
export function weide(b, a, r) {
  const L = b.an, breit = r[2] - r[0], tief = r[3] - r[1]; let bx = a.tx, bz = a.tz, bs = -1;
  for (let k = 0; k < 9; k++) {
    const x = r[0] + ((a.tx - r[0]) / breit + k * 0.382) % 1 * breit, z = r[1] + ((a.tz - r[1]) / tief + k * 0.618) % 1 * tief; let s = 9;
    for (const q of L) if (q !== a) { s = min(s, hyp(q.x - x, q.z - z)); if (q.tx !== null) s = min(s, hyp(q.tx - x, q.tz - z)); const dx = x - a.x, dz = z - a.z, l2 = dx * dx + dz * dz || 1, t = ((q.x - a.x) * dx + (q.z - a.z) * dz) / l2; if (t > 0 && t < 1) s = min(s, 0.15 + abs((q.x - a.x) * dz - (q.z - a.z) * dx) / sqrt(l2)); } // und niemand steht im Weg dorthin
    s = min(s, 1.1) - (k ? 0.05 : 0); if (s > bs) { bs = s; bx = x; bz = z; }
  }
  a.tx = bx; a.tz = bz;
}

// ---------- Türen ----------
// Durch eine Tür passt immer nur einer: Wer herauskommt, geht vor, danach wer schon auf der Schwelle ist, dann der Reihe nach. Die übrigen warten seitlich davor, höchstens GEDULD Takte, sonst klemmt ein ganzes Dorf wegen eines Trödlers.
// Offene Höfe haben ein Tor, dort gelten die Regeln der Straße
const GEDULD = 40, HAUS = 5.5; // so weit reicht der Blick von der Schwelle durchs Haus
const bringt = (u, id) => u.job === id && !!u.carry; // trägt etwas in den eigenen Betrieb: Der Wirt mit dem Fass geht vor seinen Gästen
const hinein = u => u.q?.[0]?.[0] === 'in' && u.q[0][5] && u.inb !== u.q[0][5] ? u.q[0][5] : 0; // will von draußen in dieses Haus
// Ist die Tür zugebaut, führt der Weg von anderswo durch die Wand hinein. Dort gibt es keine Schwelle, an der man warten könnte
const verstellt = (w, b) => { if (BLD[b.t].walk !== 'block') return false; const [x, z] = w.door(b), d = SPOTS[b.t]?.door || [0, BLD[b.t].s[1] / 2 + 0.5], [X, Z] = w.toWorld(b, d[0], d[1]); return hyp(x - X, z - Z) > 1.2; };
const regt = q => q.x !== q.ox || q.z !== q.oz;
const hinaus = u => { const o = u.q?.[0]; return !!u.inb && !!o && (o[0] === 'go' || (o[0] === 'in' && o[5] === u.inb && (!u.q[1] || u.q[1][0] === 'go'))); };
const kommt = (q, id) => q.inb === id && regt(q) && hinaus(q); // ist auf dem Weg hinaus
const tritt = (w, q, id, x, z) => hinein(q) === id ? w.nav.solid[w.idx(q.x, q.z)] === 1 : q.inb === id && q.q?.[0]?.[0] === 'in' && regt(q) && !hinaus(q) && hyp(q.x - x, q.z - z) < 2.7 && hyp(q.x - x, q.z - z) > hyp(q.ox - x, q.oz - z); // tritt gerade durch die Tür (x, z) ein
function tuer(w, u, id) {
  const b = w.bld(id); if (!b || !regelt(b) || eilig(u) || verstellt(w, b)) return;
  const [x, z] = w.door(b), nah = hyp(u.x - x, u.z - z); if (u.wz < 0 || nah > 1.6 || w.nav.solid[w.idx(u.x, u.z)] === 1) return; // hat schon freie Bahn oder steht in der Tür
  const lang = u.wz >= GEDULD; let zu = 0; if (u.wz < GEDULD + 12) w.some(x, z, HAUS, q => {
    if (q === u || q.u !== 'civ' || q.inside || q.up) return false; const e = hyp(q.x - x, q.z - z);
    if (kommt(q, id)) { if (!lang) zu = 2; } // kommt heraus: zur Seite
    else if (q.inb === id ? tritt(w, q, id, x, z) && e < (lang ? 0.4 : 0.9) : hinein(q) === id && (w.nav.solid[w.idx(q.x, q.z)] === 1 ? e < (lang ? 0.4 : 0.62) : q.raus !== -2 && (!lang || hyp(q.x - u.x, q.z - u.z) < 0.3) && (bringt(q, id) !== bringt(u, id) ? bringt(q, id) && nah > 0.45 : e < nah - 0.02 || (abs(e - nah) <= 0.02 && q.id < u.id)))) zu = max(zu, 1); // tritt eben ein oder steht näher an der Schwelle: stehen bleiben
    return zu === 2;
  });
  if (!zu) { if (nah > 0.45) { u.tx = x; u.tz = z; u.raus = -2; } u.wz = -1; return; } // erst wieder vor die Tür, dann hinein
  u.wz++; u.wait = max(u.wait, w.t + 2); setAnim(w, u, 'idle'); if ((zu === 1 || nah > 0.5) && !w.some(u.x, u.z, 0.36, q => q !== u && steht(q) && (q.id < u.id || q.inb))) return;
  // Platz neben der Tür: ax, az zeigt vom Haus weg
  const ax = x < b.x ? -1 : x > b.x + b.w ? 1 : 0, az = ax ? 0 : z < b.z ? -1 : 1;
  for (let k = 0; k < 16; k++) { const s = (k + u.id & 1 ? 1 : -1) * (0.6 + 0.46 * (k >> 2)), v = 0.05 + 0.5 * (k >> 1 & 1), X = x + az * s + ax * v, Z = z - ax * s + az * v; if (!frei(w, u, X, Z) || w.some(X, Z, 0.44, q => q !== u && (steht(q) || q.raus === -2)) || w.some(X, Z, 2, q => q !== u && q.raus === -2 && hyp(q.tx - X, q.tz - Z) < 0.44)) continue; u.tx = X; u.tz = Z; u.raus = -2; return; }
  if (zu === 1 || nah > 0.5) { const P = nebenan(w, u, 0.55, x, z, 0.9); if (P) { [u.tx, u.tz] = P; u.raus = -2; } } // neben der Tür ist alles voll: dahinter anstellen
}
// Wie lange steht er schon vor dieser Tür an, alles zusammengezählt (u.an)? Vor Kapelle und Kirche gehört die Schlange dazu. Überall sonst wird es einem nach acht Sekunden zu dumm: Er geht ein paar Schritte weg, tut etwas anderes und versucht es später wieder
const SATT = 80, LUFT = new Set(['alarm', 'feuer']);
const zurTuer = u => { const o = u.q?.[0]; return !o || u.inb || u.inside || u.up ? 0 : o[0] === 'in' ? o[5] || 0 : o[0] === 'go' && u.q[1]?.[0] === 'in' ? u.q[1][5] || 0 : 0; };
function anstehen(w, u) {
  const id = zurTuer(u); if (!id) { u.an = 0; return; } if (abs(u.x - u.ox) + abs(u.z - u.oz) > 0.03) return; if (++u.an < SATT || LUFT.has(u.pause) || u.eng?.f !== undefined || u.siteJob) return; const b = w.bld(id); if (!b || BLD[b.t].faith || !regelt(b)) { u.an = 0; return; }
  const [x, z] = w.door(b); if (hyp(u.x - x, u.z - z) > 6) { u.an = 0; return; } const P = nebenan(w, u, 1.7, x, z, 2.2); u.an = SATT - 15; if (!P) return; if (u.q[0][0] === 'in') u.q.unshift(['go', x, z]); u.q.unshift(['go', ...P], ['do', u.carry || u.id % 3 ? 'idle' : 'strecken', 45 + u.id % 7 * 9]); u.path = null; u.wz = u.an = 0; u.raus = -1; u.wait = 0;
}
// Ein freier Fleck im Umkreis, ab r Kacheln entfernt, nicht im Gang zu einer Tür (x, z) und mindestens weg davon. null = keiner
function nebenan(w, u, r, x, z, weg) {
  for (let k = 0; k < 40; k++) { const q = r + 0.35 * (k >> 3), a = u.id * 2.4 + (k & 7) * 0.7854, X = u.x + Math.sin(a) * q, Z = u.z + Math.cos(a) * q, i = w.idx(X, Z); if (hyp(X - x, Z - z) < weg || !frei(w, u, X, Z) || w.nav.solid[i] !== 0 || w.occ[i] && w.occ[i] !== w.occ[w.idx(u.x, u.z)] || w.trail[i] > 90 && k < 24 || !frei(w, u, (X + u.x) / 2, (Z + u.z) / 2) || abs(w.hAt(X, Z) - u.y) > 0.8 || imKarren(X, Z)) continue; if (w.some(X, Z, 2, o => o !== u && !o.inside && (hyp(o.x - X, o.z - Z) < PLATZ && steht(o) || o.raus === -2 && hyp(o.tx - X, o.tz - Z) < PLATZ))) continue; return [X, Z]; } return null;
}
// Das Haus, vor dessen Tür dieser Weg endet. Wer dorthin will, stellt sich hinten an, statt sich an der Schlange vorbeizudrücken
const bisTuer = u => hyp(u.q[0][1] - u.x, u.q[0][2] - u.z);
const anTuer = u => { const o = u.path && u.q?.[1]; return o && o[0] === 'in' && u.q[0][0] === 'go' && (u.pi === u.path.length - 1 || (u.pi > u.path.length - 4 && bisTuer(u) < 4)) ? o[5] : 0; }; // auch um die letzte Ecke herum
const HERAUS = new Map(); // je Haus einmal im Takt gerechnet, geleert in tickGasse
const wollenHeraus = (w, id) => {
  let r = HERAUS.get(id); if (r !== undefined) return r; const b = w.bld(id); r = false;
  if (b && regelt(b) && !verstellt(w, b)) { const [x, z] = w.door(b); r = w.some(x, z, HAUS, q => kommt(q, id)); }
  HERAUS.set(id, r); return r;
};
// Wer im Haus oder durch die Tür geht, läuft geradeaus auf seinen Platz zu (slide). Hinter einem anderen her hält er Abstand
// Wohnhäuser und Kirchen halten die Reihenfolge an der Schwelle selbst ein (house-entry.js). Brennt es oder rennt einer um sein Leben, wartet niemand höflich
const regelt = b => BLD[b.t].walk === 'block' && !BLD[b.t].gate && !hatTuer(b) && !(b.burn > 0), eilig = u => u.pause === 'alarm' || u.pause === 'feuer' || !!(u.q?.[0]?.[0] === 'go' && u.q[0][3]);
function folgt(w, u) { // gerechnet wird mit den Orten vom Taktbeginn, sonst zählte, wer in der Liste vorn steht
  const o = u.q[0], haus = w.bld(u.inb || o[5]); if (haus && (hatTuer(haus) || haus.burn > 0 || eilig(u))) return;
  const dx = u.x - u.ox, dz = u.z - u.oz, d = sqrt(dx * dx + dz * dz); let zx, zz; if (o[0] === 'in') { zx = o[1]; zz = o[2]; } else [zx, zz] = w.door(w.bld(u.inb)); if (hyp(zx - u.x, zz - u.z) < 0.03) return;
  const raus = hinaus(u) && !!haus && !verstellt(w, haus), [tx, tz] = raus && o[0] === 'in' ? w.door(w.bld(u.inb)) : [zx, zz], e = hyp(tx - u.ox, tz - u.oz), lang = u.wz >= GEDULD; let b = 0;
  w.some(u.ox, u.oz, 0.7, q => {
    if (q === u || q.inside || q.up || q.u !== 'civ' || (!q.path && !q.inb && !hinein(q))) return false; const X = q.ox - u.ox, Z = q.oz - u.oz, l = (X * dx + Z * dz) / d, r = hyp(X, Z); if (r > 0.6) return false;
    if (raus && q.inb === u.inb && hinaus(q)) { const f = hyp(tx - q.ox, tz - q.oz); if (r < 0.5 && (f < e - 0.005 || (f < e + 0.005 && q.id < u.id))) b = max(b, r < 0.42 ? 1 : 0.6); return false; } // hinter einem, der auch hinauswill
    const vx = q.x - q.ox, vz = q.z - q.oz, v = sqrt(vx * vx + vz * vz); if (v > 0.03 ? (vx * dx + vz * dz) / v / d < 0.5 : !u.inb || q.inb !== u.inb || hinaus(q) || hinaus(u) || q.q?.[0]?.[0] !== 'in') return false; // wer drinnen nur wartet, bis ich vorbei bin, hält mich nicht auf
    if (l > 0.02 || (l > -0.02 && q.id < u.id)) b = max(b, r < 0.42 ? 1 : 0.6); return false;
  });
  if (raus && e > 1.7 && !lang && w.some(tx, tz, HAUS, q => q !== u && q.u === 'civ' && !q.up && !q.inside && tritt(w, q, u.inb, tx, tz))) b = 1; // Steckt schon einer in der Tür, der hereinwill, lässt man ihn erst durch, noch drinnen unterm Dach
  if (b === 1 && u.wz < 0) b = 0.85; // ist an der Reihe und lässt nur dem Vordermann Platz
  else if (b === 1) { u.wz = max(1, u.wz + 1); if (lang) b = 0.6; else { setAnim(w, u, 'idle'); u.at = w.t - u.wz + 1; } } else if (u.wz > 0 && !b) u.wz = 0; // auch hier endet jede Geduld
  if (b) { u.x -= dx * b; u.z -= dz * b; }
  else if (haus && verstellt(w, haus)) { // Durch die Wand einer zugebauten Tür ist genug Platz: Dort geht man rechts aneinander vorbei
    const hx = dx / d, hz = dz / d; let s = 0; w.some(u.ox, u.oz, 1.7, q => { if (q === u || q.inside || q.up || (q.u !== 'civ' && !q.mil)) return false; const X = q.ox - u.ox, Z = q.oz - u.oz, l = X * hx + Z * hz, y = Z * hx - X * hz; if (l < -0.1 || y < -0.5 || y > 0.45) return false; const vx = q.x - q.ox, vz = q.z - q.oz; if (vx * hx + vz * hz < 0.02) s = max(s, min(0.075, (0.45 + y) / (l / 0.3 + 1))); return false; });
    if (s && hyp(zx - u.x, zz - u.z) > 0.5) { u.x -= hz * s; u.z += hx * s; }
  }
}

// ---------- Unterwegs ----------
// Jeder sieht gut eine Sekunde voraus, auf seinem Weg und auf dem der anderen, auch um die nächste Ecke. Wo sich zwei zu nah kämen, weicht er schon vorher aus: um Stehende einen Bogen, Entgegenkommenden nach rechts, hinter Langsameren aufrücken, und wer von rechts kreuzt, geht vor.
// Zwei Werte tragen die Ruhe hinein, beide gespeichert: u.qx = Schritt zur Seite je Takt, u.qz = Anteil des Schritts, der wegfällt. Beide ändern sich nur langsam, darum wird aus Ausweichen ein Bogen und kein Zucken
const ARM = 0.5, SEIT = 0.08, RUCK = 0.018; // so viel Platz braucht einer neben dem anderen; größter Schritt zur Seite und wie schnell er in zwei Takten wächst
const BLICK = [0, 2, 4, 6, 8, 10, 12], NB = BLICK.length, WEIT = 4.4, MENGE = 34, DICHT = 26; // Takte voraus; Umkreis, in dem sich zwei bis dahin treffen können; ab so vielen Leuten im Gitterfeld (6 mal 6 Kacheln) ist es ein Gedränge; mehr Nachbarn sieht keiner an
const P = [], G = []; // Gehende dieses Takts und andere in Bewegung (Karren, auf dem Weg an ihren Platz)
let Q = new Float64Array(1024); // Wünsche je Gehendem: Seite, Bremse, Abrücken x und z
let F = new Float64Array(256 * NB * 4), IX = new Int32Array(4096), IT = new Int32Array(4096).fill(-1); // je Gehendem und Blick: Ort und Richtung; Nummer der Einheit -> Stelle in F, gültig, solange IT = lauf
let lauf = 0;
const L_ = [], OT = new Float64Array(32), OS = new Float64Array(32); // Nachbarn; Hindernisse: Abstand in Gehrichtung, nach rechts

// Die Wegsuche geht von Kachel zu Kachel, ein Mensch nicht: Kurz vor einem Wegpunkt geht er schon auf den nächsten zu, wenn dazwischen nichts im Weg ist. So wird aus zwei Ecken ein Bogen. Kein Schnitt über Zäune, Stapel, Torwege und Stehende
const FRUEH = 1.2;
function kuerzen(w, u) {
  const p = u.path, S = w.nav.S, N = w.N, nav = w.nav, occ = w.occ; if (u.pi + 1 >= p.length || p[u.pi] >= S || u.siteJob || hyp(u.tx - u.x, u.tz - u.z) > FRUEH) return; const i0 = w.idx(u.x, u.z), o0 = occ[i0]; if (nav.solid[i0] !== 0 || nav.solid[p[u.pi]] !== 0 || occ[p[u.pi]] !== o0) return;
  weiter: for (const j of [2, 1]) {
    const n = p[u.pi + j]; if (n === undefined || n >= S || u.carry && u.pi + j === p.length - 1 || nav.solid[n] !== 0 || occ[n] !== o0) continue; /* mit einer Last geht er das letzte Stück wie geplant, dort wartet ein Handgriff */ const dx = n % N + 0.5 - u.x, dz = ((n / N) | 0) + 0.5 - u.z, d = hyp(dx, dz); if (d < 0.3 || d > 5) continue; const m = ceil(d / 0.22), qx = -dz / d * 0.2, qz = dx / d * 0.2;
    for (let k = 1; k <= m; k++) { const x = u.x + dx * k / m, z = u.z + dz * k / m; for (let s = -1; s < 2; s++) { const i = w.idx(x + qx * s, z + qz * s); if (nav.solid[i] !== 0 || occ[i] !== o0 || nav.voll[i] || nav.hof[i] === 3) continue weiter; } } u.pi += j; seg(w, u); return;
  }
}
const harrt = q => q.wz > 0 && q.qz > 0.8; // steht in einer Schlange an. Wer nicht dazugehört, geht um ihn herum wie um jeden Stehenden
// Wo ist u in den nächsten Takten, wenn ihn nichts aufhält?
function vorschau(w, u, i) {
  const S = w.nav.S, N = w.N, p = u.path, dx = u.x - u.ox, dz = u.z - u.oz, da0 = harrt(u) ? 0 : 1, v = da0 * sqrt(dx * dx + dz * dz) * (1 - 0.8 * u.qz); let x = u.x, z = u.z, k = p ? u.pi : -1, tx, tz, o = i * NB * 4;
  if (p) { tx = u.tx; tz = u.tz; } else { const s = u.q?.[0]; if (s?.[0] === 'in') { tx = s[1]; tz = s[2]; } else { tx = x + dx * 12; tz = z + dz * 12; } }
  let hx = tx - x, hz = tz - z, r = hyp(hx, hz) || 1e-6; hx /= r; hz /= r;
  for (let b = 0; b < NB; b++) {
    let s = b ? v * (BLICK[b] - BLICK[b - 1]) : 0, da = da0;
    while (s >= r) {
      x = tx; z = tz; s -= r; const n = k >= 0 ? p[++k] : undefined; if (n === undefined || n >= S) { s = 0; da = 0; r = 1e9; tx = x; tz = z; break; }
      tx = n % N + 0.5; tz = ((n / N) | 0) + 0.5; let ax = tx - x, az = tz - z; r = hyp(ax, az) || 1e-6; if (k < p.length - 1) { const c = 0.23 / r; tx -= az * c; tz += ax * c; ax = tx - x; az = tz - z; r = hyp(ax, az) || 1e-6; } hx = ax / r; hz = az / r;
    }
    if (r > 1e8) da = 0; else { x += hx * s; z += hz * s; r -= s; }
    F[o++] = x; F[o++] = z; F[o++] = da ? hx : 0; F[o++] = da ? hz : 0;
  }
}
// Stelle von q in F, bei Bedarf jetzt gerechnet; -1 = steht oder ist keiner von uns
function stelle(w, q) { if (q.id >= IX.length || IT[q.id] !== lauf) return -1; let i = IX[q.id]; if (i < 0) { i = ~i; IX[q.id] = i; vorschau(w, q, i); } return i * NB * 4; }
const ZUG = []; let zn = 0; // Ochse und Achse der Karren ringsum, einmal angelegt und immer wieder beschrieben
const HOPP = 0.11, WR = 0.66, WG = { zug: null, hinten: 0 }; // Abstand, den man von Ochse und Achse hält
const rollt = q => (q.kind === 'oxcart' && q.u !== 'civ' && q.path && q.qz && !haelt(q) ? 0.13 : 0); // Wagen der Händler und Weiler fahren erst später im Takt (tickWagen): so schnell werden sie gleich sein
const qo = [0, 0, 0, 0]; // Ort und Richtung des anderen zum Zeitpunkt b
function dort(q, o, b) {
  if (q.zug) { const c = q.zug; dort(c, o, b); if (q.hinten) { let hx = qo[2], hz = qo[3]; if (!hx && !hz) { hx = Math.sin(c.qx); hz = Math.cos(c.qx); } qo[0] -= hx * q.hinten; qo[1] -= hz * q.hinten; } return; } // Achse eines Karrens
  if (o >= 0) { o += b * 4; qo[0] = F[o]; qo[1] = F[o + 1]; qo[2] = F[o + 2]; qo[3] = F[o + 3]; } else { const g = rollt(q), vx = g ? Math.sin(q.qx) * g : q.x - q.ox, vz = g ? Math.cos(q.qx) * g : q.z - q.oz, v = hyp(vx, vz), t = BLICK[b]; if (v < 0.03) { qo[0] = q.x; qo[1] = q.z; qo[2] = qo[3] = 0; } else { qo[0] = q.x + vx * t; qo[1] = q.z + vz * t; qo[2] = vx / v; qo[3] = vz / v; } } }

// Die Orte aller Einheiten eines Gitterfelds hintereinander, beim ersten Blick in dieses Feld abgeschrieben: Jeder Gehende sieht neun Felder durch, und die meisten darin sind zu weit weg. Gilt, solange sich niemand bewegt
let GX = new Float64Array(1024), GZ = new Float64Array(1024), GA = new Int32Array(1), GE = new Int32Array(1), GT = new Int32Array(1).fill(-1), gn = 0; const GQ = []; // GT = lauf: das Feld steht von GA bis GE
function spiegeln(L, c) {
  if (gn + L.length > GX.length) { const a = GX, b = GZ; GX = new Float64Array((gn + L.length) * 2); GZ = new Float64Array(GX.length); GX.set(a); GZ.set(b); }
  GA[c] = gn; for (let k = 0; k < L.length; k++) { const q = L[k]; GX[gn] = q.x; GZ[gn] = q.z; GQ[gn++] = q; } GE[c] = gn; GT[c] = lauf;
}
// Vortritt auf der Gasse: Priester und Adel vor schwer Beladenen vor Unbeladenen
const WUERDE = new Set(['priest', 'lord', 'lady', 'courtier']);
const rang = q => (WUERDE.has(q.kind) ? 2 : q.carry && GOODS[q.carry] ? 1 : 0);
const wunsch = (i, a, b, c, d) => { i *= 4; Q[i] = a; Q[i + 1] = b; Q[i + 2] = c; Q[i + 3] = d; };
function schau(w, u, i) {
  const g = w.gs, W = w.gw, dx = u.x - u.ox, dz = u.z - u.oz, d = sqrt(dx * dx + dz * dz), hx = dx / d, hz = dz / d, o = stelle(w, u), meinRang = rang(u);
  let seit = 0, brems = 0, punkt = 0, kb = NB, wx = 0, wz = 0, fest = 0, trenn = 0, nr = 0.33, nx = 0, nz = 0; // fest: Seite, nach der er einem Karren ausweicht. wx, wz: wer in der Schlange zu dicht steht, rückt ein wenig ab
  const ziel = u.wz < GEDULD ? anTuer(u) : 0, rest = ziel ? bisTuer(u) : 0; L_.length = 0; zn = 0;
  if (ziel && rest < 1.5 && rest > 0.4 && wollenHeraus(w, ziel)) brems = min(1, (1.5 - rest) * 2.5); // ein paar Schritte vor der Tür stehen bleiben, damit die drinnen herauskönnen
  const enge = w.grid[((u.z / g) | 0) * W + ((u.x / g) | 0)].length; if (enge > 2 * MENGE) { wunsch(i, 0, 0, 0, 0); return; } // zwei auf jeder Kachel: Da hilft kein Ausweichen, nur Weitergehen
  let weit = WEIT; if (enge > MENGE) weit = 1.7; // im Gedränge zählt nur, wer gleich vor einem steht
  const a = max(0, ((u.x - weit) / g) | 0), b = min(W - 1, ((u.x + weit) / g) | 0), c = max(0, ((u.z - weit) / g) | 0), e = min(W - 1, ((u.z + weit) / g) | 0);
  const ux = u.x, uz = u.z; for (let j = c; j <= e; j++) for (let m = a; m <= b; m++) { const cell = j * W + m; if (GT[cell] !== lauf) spiegeln(w.grid[cell], cell); const bis = GE[cell]; for (let n = GA[cell]; n < bis; n++) {
    const X = GX[n] - ux, Z = GZ[n] - uz; if (X > weit || X < -weit || Z > weit || Z < -weit) continue; const q = GQ[n]; if (q === u || L_.length > 2 * DICHT || q.inside || q.under || q.up || q.hp <= 0 || q.u === 'wild') continue;
    const l = X * hx + Z * hz, s = Z * hx - X * hz, as = abs(s), r = sqrt(X * X + Z * Z); // l voraus, s nach rechts
    if (r < nr && u.qz > 0.6 && q.kind !== 'oxcart' && (harrt(q) || (q.x === q.ox && q.z === q.oz))) { nr = r; nx = X; nz = Z; }
    if (ziel && r < 1.05 && (hinein(q) === ziel || anTuer(q) === ziel)) { // Schlange: Wer näher an der Tür ist, bleibt vor mir
      const R = hinein(q) === ziel ? 0 : bisTuer(q), V = bringt(q, ziel) - bringt(u, ziel); if (V ? V > 0 && rest > 0.45 : R < rest - 0.02 || (R < rest + 0.02 && q.id < u.id)) { brems = max(brems, r < 0.6 ? 1 : (1.05 - r) / 0.45); if (r < 0.48) { const y = 0.3 * (0.48 - r) / (r || 1); wx -= (r ? X : 0.1) * y; wz -= (r ? Z : 0.1) * y; } continue; }
    }
    if (r < 0.42 && u.qz > 0.6 && (harrt(q) || (q.x === q.ox && q.z === q.oz)) && q.kind !== 'oxcart') { const y = 0.25 * (0.42 - r) / (r || 1); wx -= (r ? X : 0.1) * y; wz -= (r ? Z : 0.1) * y; } // wer selbst nicht weiterkommt, bleibt wenigstens nicht in einem Stehenden hängen
    if (r < 0.31 && !q.inb && q.kind !== 'oxcart') trenn = abs(s) > 0.03 ? -sign(s) : u.id < q.id ? 1 : -1; // steckt schon einer im anderen, gehen beide auseinander
    if (r < 1 && !harrt(q)) { // gleiche Richtung: aufrücken, nicht hineinlaufen
      const vx = q.x - q.ox, vz = q.z - q.oz, v = sqrt(vx * vx + vz * vz), mit = v < 0.03 ? 0 : (vx * hx + vz * hz) / v;
      if (mit > 0.6) { const l2 = -(X * vx + Z * vz) / v, hinten = l > 0.05 ? l2 < 0.05 || l > l2 + 0.01 || (l > l2 - 0.01 && u.id > q.id) : l > -0.05 && u.id > q.id; /* laufen zwei Wege zusammen, sieht jeder den anderen vor sich: Einer von beiden geht vor */ if (as < 0.38 && hinten) { if (l < 0.85) { const f = (0.85 - l) / 0.45; brems = max(brems, min(0.85, f * f + max(0, 1 - v * mit / d))); } if (l < 0.35) seit = (s > 0 ? -1 : 1) * min(0.03, (0.36 - as) / 6); } continue; }
    }
    if (r > 2.9 && (l < 0 ? true : q.x === q.ox && q.z === q.oz && !rollt(q))) continue; // steht zu weit weg oder liegt schon hinter mir
    const f = stelle(w, q), karren = q.kind === 'oxcart'; if (karren) { // zwei Kreise: der Ochse und die Achse mit dem Kasten
      if (pq(u.x, u.z, q.x + Math.sin(q.qx) * NASE, q.z + Math.cos(q.qx) * NASE, q.x - Math.sin(q.qx) * HECK, q.z - Math.cos(q.qx) * HECK) < 0.3) { brems = min(brems, 0.2); continue; } // in der engen Gasse geht es nur mitten hindurch: dann zügig
      if (q.wz < 0 && u.wz < GEDULD) { const x = q.x - Math.sin(q.qx) * HALB - u.x, z = q.z - Math.cos(q.qx) * HALB - u.z, e = hyp(x, z); if (e > 1.15 && e < 1.9 && x * hx + z * hz > e * 0.35) brems = 1; } // er wendet gerade: stehen bleiben, bis er herum ist, statt in den Kasten zu laufen
      const roll = rollt(q); for (const h of [0, ACHSE]) { const x = q.x - Math.sin(q.qx) * h, z = q.z - Math.cos(q.qx) * h, vx = roll ? Math.sin(q.qx) * roll : q.x - q.ox, vz = roll ? Math.cos(q.qx) * roll : q.z - q.oz, o1 = ZUG[zn] ||= { zug: null, hinten: 0, x: 0, z: 0, ox: 0, oz: 0 }; zn++; o1.zug = q; o1.hinten = h; o1.x = x; o1.z = z; o1.ox = x - vx; o1.oz = z - vz; L_.push(o1, f); const A = x - u.x, B = z - u.z, k = A * hx + B * hz, y = B * hx - A * hz; if (k > 0 && k < 1.25 && abs(y) < 0.5 && q.wz < GEDULD) brems = max(brems, min(0.8, (1.25 - k) * 1.6));
        if (k > -0.7 && k < 2.4 && abs(y) < WR && vx * hx + vz * hz > 0.03) { const v = y > 0 ? -1 : 1, i = frei(w, u, u.x - hz * v * 0.5, u.z + hx * v * 0.5) ? v : -v; seit = i * min(SEIT, (WR + 0.06 - abs(y)) / 5); } // überholen: beizeiten ausscheren
        else if (k > -0.4 && k < 3.3 && abs(y) < WR && (haelt(q) || !q.path || (vx * hx + vz * hz) / (hyp(vx, vz) || 1) < -0.7)) { // er kommt entgegen oder steht: rechtzeitig und entschieden zur Seite, rechts, wenn beides gleich gut ist
          if (!fest) { const v = abs(y) < 0.25 ? (u.qx < -0.02 ? -1 : 1) : y > 0 ? -1 : 1; fest = frei(w, u, u.x - hz * v * 0.6, u.z + hx * v * 0.6) ? v : -v; }
          const v = (WR + 0.06 - abs(y) * (fest * y > 0 ? -1 : 1)) / max(3, k * 2.6); if (v > fest * seit) seit = fest * min(HOPP, v);
          if (!u.siteJob || u.tx !== u.x) { const A = u.tx - x, B = u.tz - z, e = B * hx - A * hz; if (abs(A * hx + B * hz) < 1 && e * fest < WR) { const m = fest * min(0.2, WR - e * fest), X = u.tx - hz * m, Z = u.tz + hx * m; if (w.nav.hof[w.idx(X, Z)] !== 3 && frei(w, u, X - hz * fest * 0.17, Z + hx * fest * 0.17)) { u.tx = X; u.tz = Z; } } } // auch der Wegpunkt rückt aus seiner Bahn
        } }
      for (let t = 0; t < kb; t++) { let n = false; for (const h of [0, ACHSE]) { WG.zug = q; WG.hinten = h; dort(WG, f, t); if ((qo[0] - F[o + t * 4]) ** 2 + (qo[1] - F[o + t * 4 + 1]) ** 2 < WR * WR) n = true; } if (n) { kb = t; break; } }
      const M = q.wz > 0 && LADEN.find(m => m.id === q.id); if (M && !M.naht) for (const m of [M, M.hinten]) { L_.push(m, -1); for (let t = 0; t < kb; t++) if ((m.x - F[o + t * 4]) ** 2 + (m.z - F[o + t * 4 + 1]) ** 2 < 0.2) { kb = t; break; } } // er lädt: außen herum (fuhre.js)
      continue;
    }
    L_.push(q, f);
    if (!fest && meinRang < rang(q) && l > 0 && l < 2.2 && as < 0.72) {
      const v = s > 0 ? -1 : 1, seite = frei(w, u, u.x - hz * v * 0.55, u.z + hx * v * 0.55) ? v : -v;
      const stark = rang(q) > 1 ? 0.075 : 0.055;
      if (abs(seit) < stark) seit = seite * stark;
      if (l < 1.25 && as < 0.45) brems = max(brems, 0.55);
    }
    for (let t = 0; t < kb; t++) { dort(q, f, t); const x = qo[0] - F[o + t * 4], z = qo[1] - F[o + t * 4 + 1], y = x * x + z * z; if (y > (4.6 - t * 0.7) ** 2) break; if (y >= ARM * ARM) continue; const H = qo[2] * F[o + t * 4 + 2] + qo[3] * F[o + t * 4 + 3]; if (H > 0.6) continue; if (t === 0 && x * hx + z * hz < -0.12) break; kb = t; break; }
  } }
  if (kb < NB && !fest) { // In BLICK[kb] Takten käme mir jemand zu nah: Wer ist dann dort, und wo ist eine Lücke?
    const k = o + kb * 4, x = F[k], z = F[k + 1]; let fx = F[k + 2], fz = F[k + 3], n = 0; if (!fx && !fz) { fx = hx; fz = hz; }
    for (let m = 0; m < L_.length; m += 2) for (let t = kb; t <= min(NB - 1, kb + 1); t++) {
      dort(L_[m], L_[m + 1], t); const X = qo[0] - F[o + t * 4], Z = qo[1] - F[o + t * 4 + 1], l = X * fx + Z * fz, s = Z * fx - X * fz; if (l < -0.5 || l > 0.75 || s > 1.7 || s < -1.7) continue; const H = qo[2] * fx + qo[3] * fz, geht = qo[2] || qo[3];
      if (L_[m].zug) { if (geht && abs(H) < 0.6 && l > 0) brems = max(brems, kb < 5 ? 1 : 0.7); if (n < 30) { OT[n] = l; OS[n++] = s - 0.17; OT[n] = l; OS[n++] = s + 0.17; } break; } // den Karren lässt man durch
      if (geht && H > 0.6) continue;
      const otherRang = rang(L_[m]), versatz = otherRang > meinRang ? 0.15 : otherRang < meinRang ? 0.8 : 0.5;
      if (geht && H > -0.4) { if (s > -0.05 && s < 0.6 && X * X + Z * Z < ARM * ARM * 1.2 && meinRang <= otherRang) brems = max(brems, kb < 5 ? 0.7 : 0.4); continue; } // quer: von rechts (und mit Vortritt) geht vor
      if (n < 32) { OT[n] = l; OS[n++] = geht ? (s > 0.2 ? s + ARM * versatz : s - ARM * versatz) : s; } break; // entgegen: bei Vortritt weicht der Unbeladene großzügiger aus
    }
    if (n) {
      const v = luecke(w, u, x, z, fx, fz, n), t = max(1.5, BLICK[kb] - 2.5), bis = hyp(u.tx - u.x, u.tz - u.z);
      if (v) { if (d * BLICK[kb] <= bis + 0.1 || u.path === null) { const y = max(-SEIT, min(SEIT, v / t)); seit = seit * y > 0 && abs(seit) > abs(y) ? seit : y; } else punkt = max(-0.16, min(0.16, v / t)); }
    }
  }
  if (nr < 0.33 && wx * wx + wz * wz < 0.0016) { let v = (u.id & 1 ? 0.055 : -0.055) / (nr || 1); if (!frei(w, u, u.x - nz * v * 4, u.z + nx * v * 4)) v = -v; wx += -nz * v - nx * abs(v) * 0.5; wz += nx * v - nz * abs(v) * 0.5; if (!nr) wx = u.id & 1 ? 0.05 : -0.05; } // eingeklemmt zwischen Schlange und Knienden: seitlich heraus, statt im anderen stehen zu bleiben
  if (trenn && abs(seit) < 0.05) seit = trenn * 0.06; wunsch(i, seit, brems, wx, wz); if (!u.siteJob) rueckePunkt(w, u);
  if (punkt && !u.siteJob) { const k = o + kb * 4, fx = F[k + 2], fz = F[k + 3], X = u.tx - fz * punkt, Z = u.tz + fx * punkt; if (w.nav.hof[w.idx(X, Z)] !== 3 && frei(w, u, X + 0.16, Z) && frei(w, u, X - 0.16, Z) && frei(w, u, X, Z + 0.16) && frei(w, u, X, Z - 0.16)) { u.tx = X; u.tz = Z; } }
}
// Steht jemand genau dort, wo der Weg abknickt oder endet, rückt dieser Punkt ein Stück von ihm weg: Sonst liefe man nach dem schönsten Bogen doch wieder auf ihn zu
function rueckePunkt(w, u) {
  if (abs(u.tx - u.x) + abs(u.tz - u.z) > 2.6 || w.nav.hof[w.idx(u.tx, u.tz)] === 3) return; let x = 0, z = 0;
  for (let k = 0; k < L_.length; k += 2) { const q = L_[k]; if (abs(q.x - u.tx) > ARM || abs(q.z - u.tz) > ARM || abs(q.x - q.ox) + abs(q.z - q.oz) > 0.03) continue; let X = u.tx - q.x, Z = u.tz - q.z, l = hyp(X, Z); if (l >= ARM) continue; if (l < 0.03) { X = u.z - q.z; Z = q.x - u.x; l = hyp(X, Z) || 1; } const f = (ARM - min(l, ARM)) / l; x += X * f; z += Z * f; }
  if (!x && !z) return; const l = hyp(x, z), f = min(1, 0.12 / l); x = u.tx + x * f; z = u.tz + z * f; if (frei(w, u, x + 0.15, z) && frei(w, u, x - 0.15, z) && frei(w, u, x, z + 0.15) && frei(w, u, x, z - 0.15)) { u.tx = x; u.tz = z; }
}
// Steht jemand im Weg, oft zu zweit im Gespräch, wird die nächste Lücke angesteuert, die für alle zusammen reicht. Wer schon ausweicht, bleibt bei seiner Seite. (x, z) = Ort der Begegnung, (hx, hz) = Gehrichtung dort
function luecke(w, u, x, z, hx, hz, n) {
  let best = 0, bw = -1e9; const pruef = o => {
    if (abs(o) > 1.3) return; let platz = ARM; for (let k = 0; k < n; k++) platz = min(platz, abs(OS[k] - o));
    const wert = platz * 7 - abs(o) - (o * u.qx < 0 ? 0.3 : 0) + (o > 0 ? 0.03 : 0); if (wert <= bw) return;
    if (abs(o) > 0.05 && (!frei(w, u, x - hz * o, z + hx * o) || !frei(w, u, x - hx * 0.3 - hz * o, z - hz * 0.3 + hx * o))) return;
    bw = wert; best = o;
  };
  pruef(0); for (let k = 0; k < n; k++) { pruef(OS[k] + ARM); pruef(OS[k] - ARM); for (let q = 0; q < k; q++) pruef((OS[k] + OS[q]) / 2); }
  return best;
}

function gehe(w, u, seit, brems, wx, wz) {
  const dx = u.x - u.ox, dz = u.z - u.oz, d = sqrt(dx * dx + dz * dz), hx = dx / d, hz = dz / d, R = 0.17;
  if (brems >= 0) {
    if (brems > 0.99) u.wz += 2; else if (u.wz && !brems) u.wz = 0;
    u.qz = max(0, u.qz + max(-0.2, min(0.4, brems - u.qz))); if (u.qz < 0.004) u.qz = 0;
    if (seit && !frei(w, u, u.x - hz * (seit > 0 ? 0.4 : -0.4), u.z + hx * (seit > 0 ? 0.4 : -0.4))) seit = 0;
    const ruck = abs(seit) > SEIT || abs(u.qx) > SEIT ? RUCK * 2 : RUCK; u.qx += max(-ruck, min(ruck, seit - u.qx)); if (abs(u.qx) < 0.002 && !seit) u.qx = 0;
  }
  if (u.qz > 0.95 && u.wz > 0) { setAnim(w, u, 'idle'); u.at = w.t - max(0, u.wz - 5); } // steht in der Schlange, seit wz Takten
  if (!u.qx && !u.qz) return;
  let x = u.x - dx * u.qz, z = u.z - dz * u.qz; if (wx || wz) { if (frei(w, u, x + wx * 3, z + wz * 3)) { x += wx; z += wz; } else if (frei(w, u, x + wx * 3, z)) x += wx; else if (frei(w, u, x, z + wz * 3)) z += wz; } // an der Hauswand entlang
  const X = x - hz * u.qx, Z = z + hx * u.qx;
  if (u.qx && frei(w, u, X + R, Z) && frei(w, u, X - R, Z) && frei(w, u, X, Z + R) && frei(w, u, X, Z - R)) { u.x = X; u.z = Z; } else { u.qx = 0; if (!frei(w, u, x, z)) return; u.x = x; u.z = z; }
  u.y = w.hAt(u.x, u.z);
}

// Auf dem Wehrgang ist kein Platz zum Ausweichen: Jeder geht rechts (move.js, spur), und wer hinter einem Langsameren herkommt, rückt auf
function wehrgang(w, u) {
  const dx = u.x - u.ox, dz = u.z - u.oz, d = hyp(dx, dz); let b = 0;
  w.some(u.ox, u.oz, 0.9, q => {
    if (q === u || !q.up || q.u !== 'civ' || !q.path) return false; const X = q.ox - u.ox, Z = q.oz - u.oz, l = (X * dx + Z * dz) / d, s = abs(X * dz - Z * dx) / d; if (l > 0.8 || s > 0.3 || l < -0.03 || (l < 0.03 && q.id > u.id)) return false;
    const vx = q.x - q.ox, vz = q.z - q.oz, v = hyp(vx, vz); if (v < 0.01 || (vx * dx + vz * dz) / v / d > 0.5) b = max(b, min(0.85, ((0.8 - l) / 0.42) ** 2)); return false;
  });
  if (b) { u.x -= dx * b; u.z -= dz * b; u.y -= (u.y - u.oy) * b; }
}

// ---------- Ochsenkarren ----------
// Der Ochse steckt in der Deichsel, die Achse liegt ACHSE hinter ihm. Sie kann nur rollen, nicht seitlich rutschen: Der Wagen folgt dem Ochsen, statt sich um ihn zu drehen.
// u.qx = wohin die Deichsel zeigt, u.qz = 1, sobald das gilt. u.wz: 0 = fährt, über 0 = steht seit so vielen Takten, unter 0 = wendet (-2 bis -7: Art mal zwei, eins mehr nach rechts). Der Karren weicht keinem Fußgänger aus, die Leute weichen ihm. Karren untereinander: karren.js
export const ACHSE = 1.15;
const EINSCHLAG = 0.95, HALB = ACHSE / 2, SCHWENK = 0.1, MAUL = 0.42; // MAUL: so weit reicht der Ochse nach vorn, lieber nicht in Hauswand oder Tretrad; so weit darf der Ochse schräg zur Deichsel ziehen; halber Wagen; so schnell dreht, wer auf der Stelle wendet, je Takt
const BOGEN = 1, RAD = 2, STELLE = 3; // Wenden: im Bogen, wo Platz ist; um die stehende Achse herum, wo es enger ist; und in einer Gasse, in die er kaum passt, um die eigene Mitte
// Kommt ein Karren von (x, z) dorthin, ohne auf die Mauer zu steigen? Ist er eingemauert, meldet der Ochsenposten den versperrten Weg (jobs.js)
export const fahrbar = (w, [x, z], pl) => { const i = w.idx(x, z), a = w.nav.pass(i, pl) ? i : w.nav.nearest(x, z, pl); return (X, Z) => a >= 0 && w.nav.reach(a, w.idx(X, Z), pl, true); };
const dreh = a => Math.atan2(Math.sin(a), Math.cos(a));
let besetzt = 0; // so oft stand beim Planen ein anderer Karren im Weg
const leer = (w, u, x, z) => frei(w, u, x, z) && (w.nav.hof[w.idx(x, z)] !== 3 || w.nav.hof[w.idx(u.x, u.z)] === 3), kommtDurch = (w, u, x, z, y) => leer(w, u, x, z) && leer(w, u, x - Math.sin(y) * ACHSE, z - Math.cos(y) * ACHSE) && !(wagenDa(w, u, x, z, y) && ++besetzt); // über gestapelte Ware fährt er keinen Bogen
const K = { x: 0, z: 0, y: 0 }; // Karren auf Probe
function wende(art, s, d) { // ein Schritt der Länge d nach links oder rechts (s)
  if (art === BOGEN) { K.x += Math.sin(K.y + s * EINSCHLAG) * d; K.z += Math.cos(K.y + s * EINSCHLAG) * d; K.y += s * d * Math.sin(EINSCHLAG) / ACHSE; return; }
  const r = art === RAD ? ACHSE : HALB, y = K.y + s * (art === RAD ? d * 0.85 / ACHSE : SCHWENK); K.x += (Math.sin(y) - Math.sin(K.y)) * r; K.z += (Math.cos(y) - Math.cos(K.y)) * r; K.y = y;
}
function mittig(w, u) { // wer zwischen zwei Wänden wendet, rückt dabei in die Mitte der Gasse
  const x = K.x - Math.sin(K.y) * HALB, z = K.z - Math.cos(K.y) * HALB, zu = (a, b) => !frei(w, u, a, b), rueck = v => max(-0.04, min(0.04, Math.floor(v) + 0.5 - v));
  if (zu(x - 1, z) && zu(x + 1, z)) K.x += rueck(x); if (zu(x, z - 1) && zu(x, z + 1)) K.z += rueck(z);
}
const schief = (x, z) => dreh(Math.atan2(x - K.x, z - K.z) - K.y); // so weit liegt (x, z) neben der Deichsel
// Womit kommt der Ochse so herum, dass (x, z) wieder vor ihm liegt? Jede Art wird bis zum Ende durchgerechnet. 0 = mit keiner: Der Punkt liegt unter dem Wagen
function wendeplan(w, u, y, x, z, e) {
  let best = 0, bw = 1e9; const s0 = e < 0 ? -1 : 1;
  for (const art of [BOGEN, RAD, STELLE]) for (const s of [s0, -s0]) {
    if (s !== s0 && abs(e) < 2) continue; K.x = u.ox; K.z = u.oz; K.y = y; let n = 0, eng = 0, gut = false;
    for (; n < 45; n++) { wende(art, s, art === STELLE ? 0 : 0.15); if (art !== STELLE && !kommtDurch(w, u, K.x, K.z, K.y)) break; if (art !== STELLE && !frei(w, u, K.x + Math.sin(K.y) * MAUL, K.z + Math.cos(K.y) * MAUL)) eng++; if (abs(schief(x, z)) <= EINSCHLAG) { gut = true; break; } }
    const wert = min(1.5, eng * 0.25) + n * 0.15 * (art === RAD ? 1.2 : 1) + hyp(x - K.x, z - K.z) + (art === RAD ? 0.7 : art === STELLE ? 9 : 0) + (s === s0 ? 0 : 0.2); if (gut && wert < bw) { bw = wert; best = -(2 * art + (s > 0 ? 1 : 0)); }
  }
  return best;
}
// Der Ochse hält eine Handbreit Abstand zu Hauswand und Fels, die Achse geht mit: Nach einer Wende steht er manchmal so, dass der gerade Weg eine Ecke streift
function vonDerWand(w, u) {
  const y = u.qx; let X = 0, Z = 0;
  for (const h of [-0.2, ACHSE]) { const x = u.x - Math.sin(y) * h, z = u.z - Math.cos(y) * h, R = h < 0 ? 0.2 : 0.12, m = h < 0 ? 0.05 : 0.03, f = (a, b) => frei(w, u, a, b);
    if (!f(x, z)) { const a = x - Math.floor(x), b = z - Math.floor(z); let t = 1, q = null; for (const [d, i, k] of [[a, -1, 0], [1 - a, 1, 0], [b, 0, -1], [1 - b, 0, 1]]) if (d < t && f(x + i * (d + 0.05), z + k * (d + 0.05))) { t = d; q = [i, k]; } if (q) { X += q[0] * m; Z += q[1] * m; } continue; }
    const l = f(x - R, z), r = f(x + R, z), o = f(x, z - R), n = f(x, z + R); if (l !== r) X += l ? -m : m; if (o !== n) Z += o ? -m : m; }
  X = max(-0.05, min(0.05, X)); Z = max(-0.05, min(0.05, Z)); if ((X || Z) && (frei(w, u, u.x + X, u.z + Z) || !frei(w, u, u.x, u.z))) { u.x += X; u.z += Z; u.y = w.hAt(u.x, u.z); }
}
// Wo ist der Karren in den nächsten n Schritten der Länge d? Schreibt Ort und Richtung nach B, B[0..2] = jetzt. Gibt zurück, wie viele es sind: Am Ziel hört es auf
export function vorausrollen(w, u, B, n, d) {
  const S = w.nav.S, N = w.N, p = u.path; let k = u.pi, tx = u.tx, tz = u.tz, wz = u.wz; K.x = u.ox; K.z = u.oz; K.y = u.qz ? u.qx : u.yaw; B[0] = K.x; B[1] = K.z; B[2] = K.y;
  for (let i = 1; i <= n; i++) {
    while (hyp(tx - K.x, tz - K.z) < d * 0.8) { const m = p[++k]; if (m === undefined || m >= S) return i; tx = m % N + 0.5; tz = ((m / N) | 0) + 0.5; }
    const e = schief(tx, tz); if (abs(e) > EINSCHLAG) { if (wz < 0) wende(-wz >> 1, wz & 1 ? 1 : -1, d); else wende(BOGEN, e < 0 ? -1 : 1, d); } else { wz = 0; K.x += Math.sin(K.y + e) * d; K.z += Math.cos(K.y + e) * d; K.y += d * Math.sin(e) / ACHSE; }
    B[i * 3] = K.x; B[i * 3 + 1] = K.z; B[i * 3 + 2] = K.y;
  }
  return n + 1;
}
function karre(w, u) { rolle(w, u); if (u.x !== u.ox || u.z !== u.oz) vonDerWand(w, u); }
function rolle(w, u) {
  if (!u.qz) { u.qz = 1; u.qx = u.yaw; u.wz = 0; }
  const dx = u.x - u.ox, dz = u.z - u.oz, d = hyp(dx, dz), y = u.qx; if (d < 1e-4) { u.yaw = y; u.wz = max(0, u.wz) + 1; return; }
  if (d > 0.6 || u.up) { u.qx = u.yaw; u.wz = 0; return; }
  if (u.wz > 0) u.wz = 0; let e = dreh(Math.atan2(dx, dz) - y);
  if (u.path && abs(e) > EINSCHLAG) {
    // Ein Wegpunkt neben oder hinter dem Wagen ist kein Grund für eine Schleife: Sieht der Ochse schon den nächsten, geht er gleich dorthin
    const auf = () => { u.pi++; seg(w, u); u.wz = 0; }, zielt = () => dreh(Math.atan2(u.tx - u.ox, u.tz - u.oz) - y), i = w.idx(u.ox, u.oz);
    while (abs(e = zielt()) > EINSCHLAG && u.pi < u.path.length - 1 && u.path[u.pi + 1] < w.nav.S && w.nav.clear(i, u.path[u.pi + 1], u.pl, 1, true)) auf();
    const warte = v => { u.x = u.ox; u.z = u.oz; u.yaw = y; u.wz = v; setAnim(w, u, 'idle'); };
    if (abs(e) > EINSCHLAG && !u.wz) { besetzt = 0; u.wz = wendeplan(w, u, y, u.tx, u.tz, e); if (besetzt && (!u.wz || -u.wz >> 1 === STELLE) && wartetBeimWenden(w, u)) return warte(1); } // da steht ein anderer Karren: erst wenden, wenn er weg ist
    if (abs(e) > EINSCHLAG && !u.wz) { if (u.pi < u.path.length - 1) auf(); else { u.tx = u.ox; u.tz = u.oz; } u.x = u.ox; u.z = u.oz; u.yaw = y; return; } // er steht darauf, das genügt
    if (abs(e) > EINSCHLAG) {
      const art = -u.wz >> 1, s = u.wz & 1 ? 1 : -1; K.x = u.ox; K.z = u.oz; K.y = y; wende(art, s, d); if (wagenDa(w, u, K.x, K.z, K.y) && wartetBeimWenden(w, u)) return warte(u.wz);
      if (art !== STELLE && !kommtDurch(w, u, K.x, K.z, K.y)) { u.wz = -(2 * STELLE + (e > 0 ? 1 : 0)); K.x = u.ox; K.z = u.oz; K.y = y; wende(STELLE, e > 0 ? 1 : -1, d); }
      if (-u.wz >> 1 === STELLE) mittig(w, u);
      u.x = K.x; u.z = K.z; u.y = w.hAt(u.x, u.z); u.qx = u.yaw = dreh(K.y); return;
    }
    const f = min(d, hyp(u.tx - u.ox, u.tz - u.oz)); u.x = u.ox + Math.sin(y + e) * f; u.z = u.oz + Math.cos(y + e) * f; u.y = w.hAt(u.x, u.z); // der neue Punkt liegt vor ihm
  }
  u.wz = 0; u.qx = u.yaw = dreh(y + d * Math.sin(e) / ACHSE);
}
// Wer vor den Rädern steht und an keinen Platz gebunden ist, macht Platz
function platzDa(w, u) {
  const hx = Math.sin(u.qx), hz = Math.cos(u.qx); w.some(u.x + hx, u.z + hz, 1.3, q => {
    if (q === u || q.u !== 'civ' || q.path || q.inb || q.inside || q.up || q.raus !== -1 || q.siteJob || !q.q?.length || q.q[0][0] === 'in') return false; const X = q.x - u.x, Z = q.z - u.z, l = X * hx + Z * hz, s = Z * hx - X * hz; if (l < -0.2 || l > 1.7 || abs(s) > 0.55) return false;
    for (const r of s > 0 ? [1, -1] : [-1, 1]) for (const v of [0.75, 1]) { const x = u.x + hx * l - hz * r * v, z = u.z + hz * l + hx * r * v; if (frei(w, q, x, z) && !w.some(x, z, 0.4, k => k !== q && steht(k))) { q.tx = x; q.tz = z; q.raus = -2; return false; } } return false;
  });
}

// Schwenkt der Karren einem Fußgänger vor die Füße, springt der im letzten Augenblick zur Seite, weg von der Deichsel und nicht vor dem Ochsen her
function rad(w, c) {
  const sx = Math.sin(c.qx), cz = Math.cos(c.qx); w.some(c.x - sx * HALB, c.z - cz * HALB, 1.6, q => {
    if (q.u !== 'civ' || q.kind === 'oxcart' || !q.path || q.inb || q.up || q.inside) return false; const X = q.x - c.x, Z = q.z - c.z, l = X * sx + Z * cz, s = Z * sx - X * cz, a = abs(s); if (l > 0.65 || l < -1.55 || a >= 0.5) return false;
    // Beim Einschwenken kann der eigene Schritt quer auf die Deichsel
    // größer sein als das Ausweichen. Erst diesen Anteil zurücknehmen.
    const quer = (q.z - q.oz) * sx - (q.x - q.ox) * cz;
    for (const v of a < 0.06 && q.qx ? [sign(q.qx * ((q.x - q.ox) * sx + (q.z - q.oz) * cz)) || 1] : s < 0 ? [-1, 1] : [1, -1]) {
      const m = min(HOPP + max(0, -v * quer), 0.5 - a), A = q.x - cz * v * m, B = q.z + sx * v * m;
      if (!frei(w, q, A, B) || !frei(w, q, A - cz * v * 0.15, B + sx * v * 0.15)) continue;
      q.x = A; q.z = B; q.y = w.hAt(A, B); return false;
    }
    return false;
  });
}

// Ochsenfahrer-Streit: Versperren Fußgänger einem fahrenden Karren länger den Weg, hält er kurz, der Fuhrmann schimpft,
// die Leute antworten und machen schließlich seitlich Platz. Rein deterministisch über hash2 / w.t.
const FAHRER_RUFE = ['Aus dem Weg da!', 'Platz für das Gespann!', 'Seht ihr die Ochsen nicht?', 'Macht endlich Gasse!'];
const VOLK_RUFE = ['Fahr doch außen herum!', 'Immer diese Eile!', 'Wir standen zuerst hier!', 'Jaja, wir gehen ja schon!'];
function karrenStreit(w, u) {
  if (u.inside || u.up || !u.path || u.hp <= 0) { if (u.kar?.stau) u.kar.stau = 0; return false; }
  const y = u.qz ? u.qx : u.yaw, hx = Math.sin(y), hz = Math.cos(y);
  const imWegLeute = [];
  w.some(u.x + hx * 1.4, u.z + hz * 1.4, 2.0, q => {
    // Hinter dem Zaun steht der Arbeiter am Werkstück. Der Fuhrmann
    // darf ihn weder versetzen noch zwischen Griff und Last unterbrechen.
    if (q === u || q.u !== 'civ' || q.kind === 'oxcart' || q.inside || q.inb || q.up || q.hp <= 0 || q.siteJob || q.pause || q.crim || q.q?.[0]?.[0] === 'in' || q.job && !q.path) return false;
    const X = q.x - u.x, Z = q.z - u.z, l = X * hx + Z * hz, s = Z * hx - X * hz;
    if (l > 0.35 && l < 2.65 && abs(s) < 0.85 && abs(q.x - q.ox) + abs(q.z - q.oz) < 0.04) imWegLeute.push({ q, l, s });
    return false;
  });
  if (!imWegLeute.length) { if (u.kar?.stau) u.kar.stau = 0; return false; }
  const K = u.kar ||= {};
  if (K.rufT > w.t) {
    // Abklingzeit läuft: Leute trotzdem sanft zur Seite bitten, falls sie noch kleben.
    for (const { q, l, s } of imWegLeute) if (q.raus === -1 && !q.siteJob && q.q?.[0]?.[0] !== 'in') {
      const r = s >= 0 ? 1 : -1;
      for (const v of [1.1, 1.5]) { const tx = u.x + hx * l - hz * r * v, tz = u.z + hz * l + hx * r * v; if (frei(w, q, tx, tz)) { q.tx = tx; q.tz = tz; q.raus = -2; q.path = null; break; } }
    }
    return false;
  }
  K.stau = (K.stau || 0) + 1;
  if (K.stau === 10) {
    const spruch = FAHRER_RUFE[(u.id + (w.t >> 5)) % FAHRER_RUFE.length];
    w.emit('float', { pl: u.pl, x: u.x, z: u.z, y: u.y + 1.85, txt: spruch });
    w.sfx('ox', u.x, u.z, 0.45);
    for (let i = 0; i < min(2, imWegLeute.length); i++) {
      const { q } = imWegLeute[i], a = Math.atan2(u.x - q.x, u.z - q.z), an = i === 0 ? 'schimpfen' : 'talk';
      q.yaw = a;
      if (q.q?.length && q.q[0][0] === 'do' && !q.siteJob) q.q.unshift(['do', an, 18, a, 0, 0, 'streit']);
      else if (!q.path && !q.siteJob) { q.q ||= []; q.q.unshift(['do', an, 18, a, 0, 0, 'streit']); }
    }
  }
  if (K.stau === 20) {
    const { q } = imWegLeute[0];
    const antwort = VOLK_RUFE[(q.id + (w.t >> 5)) % VOLK_RUFE.length];
    w.emit('float', { pl: q.pl, x: q.x, z: q.z, y: q.y + 1.65, txt: antwort });
  }
  if (K.stau >= 26) {
    K.rufT = w.t + 260;
    K.stau = 0;
    for (const { q, l, s } of imWegLeute) if (!q.siteJob && q.q?.[0]?.[0] !== 'in') {
      const r = s >= 0 ? 1 : -1;
      for (const v of [1.15, 1.55, 1.9]) {
        const tx = u.x + hx * l - hz * r * v, tz = u.z + hz * l + hx * r * v;
        if (frei(w, q, tx, tz)) { q.tx = tx; q.tz = tz; q.raus = -2; q.path = null; break; }
      }
    }
    return false;
  }
  halte(w, u); if (u.qz) u.yaw = u.qx;
  return true;
}

// Ein Karren hat angehalten: Wer hier entlang wollte, sucht im nächsten Takt neu und geht außen herum
function umgehen(w, c, L) { let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; for (const i of L) { const x = i % w.N, z = (i / w.N) | 0; x0 = min(x0, x); x1 = max(x1, x); z0 = min(z0, z); z1 = max(z1, z); } const p = c.path; c.path = null; verbaut(w, x0, z0, x1 + 1, z1 + 1, new Set(L), 14); c.path = p;
  for (const u of w.units) if (u.u === 'civ' && !u.job && !u.pause && !u.carry && !u.inside && !u.inb && u.path && u.q[0]?.[0] === 'go' && u.q.some(s => typeof s[6] === 'string')) { const z = u.q.find(s => s[0] === 'in') || u.q[0]; if (L.includes(w.idx(z[1], z[2]))) { u.q = []; u.path = null; } } // wollte dort nur herumstehen: Er sucht sich etwas anderes, statt sich in den Wagen zu stellen
}

export function tickGasse(w) {
  for (const p of w.pl) if (p.feast && w.t - p.feastT === 1) { const T = tafel(w, p); if (T) verbaut(w, ...T); } // eben wird aufgetischt: Wer quer darüber wollte, geht außen herum
  P.length = G.length = 0; HERAUS.clear(); LADEN.length = KA.length = 0; for (const u of w.units) if (u.kind === 'oxcart') { KA.push(u); const M = ladeplatz(w, u); if (M) { M.id = u.id; LADEN.push(M); } } torwege(w, KA); begegnen(w, KA);
  for (const u of w.units) {
    if (u.u !== 'civ' || u.hp <= 0) continue;
    if (!u.path && (u.up || u.lk)) landen(w, u); // auf Treppe oder Leiter unterbrochen
    if (u.raus >= 0) heraus(w, u); else if (u.raus === -2) beiseite(w, u);
    else if ((w.t + u.id) % 4 === 0 && locker(w, u) && w.grid[((u.z / w.gs) | 0) * w.gw + ((u.x / w.gs) | 0)].length < 2 * MENGE) abseits(w, u);
    if (!u.path && !u.inside && !u.up && !u.siteJob && u.raus === -1 && u.q?.length) { const h = hinein(u), o = u.q[0][0]; if (h) tuer(w, u, h); else if (u.wz && !u.inb && u.kind !== 'oxcart') u.wz = 0; if ((u.x !== u.ox || u.z !== u.oz) && (o === 'in' || (o === 'go' && u.inb && BLD[w.bld(u.inb)?.t]?.walk === 'block'))) folgt(w, u); }
    const laeuft = !u.inside && !u.up && !u.lk && (u.x !== u.ox || u.z !== u.oz);
    if (u.kind === 'oxcart') { if (u.inside) u.qz = 0; else { if (karrenStreit(w, u)) { G.push(u); continue; } if (haelt(u)) gehalten(u); if (haelt(u) && zurueck(w, u)) { G.push(u); continue; } if (haelt(u)) halte(w, u); karre(w, u); if (laeuft) { platzDa(w, u); G.push(u); } const L = haltGemacht(w, u); if (L) umgehen(w, u, L); } continue; }
    if (u.up && u.path && !u.lk && w.nav.dk[w.idx(u.x, u.z)] === 1 && (u.x !== u.ox || u.z !== u.oz)) wehrgang(w, u);
    if (abs(u.qx) > HOPP + 1e-9) u.qx = u.qz = u.wz = 0; // eben war er noch der Karren, da ist u.qx die Richtung der Deichsel. Heilt auch Stände, die genau dann gespeichert wurden
    if (u.path && !u.inb && !u.up && !u.lk && vorEngstelle(w, u)) { if (u.x !== u.ox || u.z !== u.oz) G.push(u); continue; } if (u.eng && !u.path) u.eng = null;
    if (u.aus && !u.path) u.aus = null; else if (laeuft && u.path && !u.inb || u.aus) { if (ausDerBahn(w, u)) { if (u.x !== u.ox || u.z !== u.oz) G.push(u); continue; } }
    if (laeuft && u.path && !u.inb && w.nav.pass(w.idx(u.x, u.z), u.pl)) { if ((w.t + u.id) & 1) kuerzen(w, u); P.push(u); } else { u.qx = u.qz = 0; if (laeuft) G.push(u); }
  }
  // Erst sagen alle, wohin sie gehen, dann schauen alle, dann gehen alle: Die Reihenfolge ist egal
  const n = P.length + G.length; if (F.length < n * NB * 4) F = new Float64Array(n * NB * 8); if (Q.length < P.length * 4) Q = new Float64Array(P.length * 8); if (IX.length < w.nid) { IX = new Int32Array(w.nid * 2); IT = new Int32Array(w.nid * 2).fill(-1); }
  lauf = (lauf + 1) % 1e9; for (let k = 0; k < n; k++) { const u = k < P.length ? P[k] : G[k - P.length]; IX[u.id] = ~k; IT[u.id] = lauf; }
  if (GT.length < w.grid.length) { GA = new Int32Array(w.grid.length); GE = new Int32Array(w.grid.length); GT = new Int32Array(w.grid.length).fill(-1); } gn = 0;
  // Jeder schaut jeden zweiten Takt, dazwischen geht er weiter, wie er es sich vorgenommen hat
  for (let k = 0; k < P.length; k++) if ((w.t + P[k].id) & 1) schau(w, P[k], k); else wunsch(k, 0, -1, 0, 0);
  for (let k = 0; k < P.length; k++) gehe(w, P[k], Q[4 * k], Q[4 * k + 1], Q[4 * k + 2], Q[4 * k + 3]);
  for (const u of G) if (u.kind === 'oxcart') rad(w, u);
  for (const u of w.units) if ((u.an || u.wz > 0) && u.u === 'civ' && u.kind !== 'oxcart' && u.hp > 0) anstehen(w, u);
}
// Die Wagen der Händler, Weiler und Festgäste fahren erst später im Takt (events.js, fest.js, audienz.js), darum rollt ihre Achse danach. Aufruf in world.tick
export function tickWagen(w) {
  for (const u of w.units) if (u.kind === 'oxcart' && u.u !== 'civ' && u.hp > 0 && !u.inside) { if (karrenStreit(w, u)) { halte(w, u); continue; } if (haelt(u) && zurueck(w, u)) continue; if (haelt(u)) halte(w, u); if (u.x !== u.ox || u.z !== u.oz) { karre(w, u); rad(w, u); } else if (u.path && u.qz) u.yaw = u.qx; else { u.qx = u.yaw; u.qz = 1; } }
}
