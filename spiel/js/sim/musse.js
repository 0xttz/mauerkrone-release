// Muße: Wer keine Arbeit hat, tut etwas Erkennbares an einem passenden Ort, und man sieht der Burg dabei an, wie es ihr geht.
// people.js ruft einmal je Takt umsicht(): Kippt die Lage einer Burg, reagiert der ganze Hof, auch wenn gerade niemand etwas Neues sucht. Und es ruft musse(), sobald jemand nichts mehr vorhat. Die Tätigkeit steht als gewöhnliche Schrittliste in u.q (Schritte: OP in jobs.js) und ist mit u.q wieder weg:
// Arbeit, Aushebung und Schrecken unterbrechen sie also wie bisher ohne jede Rücksprache.
//
// Marke: die Schritte 'do' und 'hide' tragen hinten [4] Ort, [5] Platz, [6] Tätigkeit. Daraus ergibt sich, wer wo steht; eigene Felder an der Einheit braucht es nicht.
// Gespeichert wird nur p.musse { t: nächste Prüfung, l: Lage, k: letzter Kirchgang, kv: letztes Läuten, f: Feinde im Umland, nr: letzter Ruf bei Regen } und je Mensch u.sz (bis dahin genug geschwatzt), u.vn (zuletzt verneigt), u.hier (Ort, an dem er gerade ist, und seit wann, gesetzt in runde.js), sonst liefe eine geladene Partie anders weiter als die laufende.
// p._orte (gilt bis zum nächsten Bau) und p._leute (gilt einen Takt) lassen sich jederzeit aus dem Stand der Welt neu bilden.
import { TUN, HIN, TRAEGT, PLATZ, ANGER, DORFPLATZ, LAGE, OHNE_GEFOLGE, MASS, VIERTEL, LAEUTEN, ZECHE, GREIS, RUNDE, TISCH, MORGENS, BANK, SITZT, REGEN, HEIM } from '../data/musse.js';
import { feastTable } from '../core/feast-table.js';
import { BLD } from '../data/buildings.js';
import { FOODS } from '../data/goods.js';
import * as BAL from '../data/balance.js';
import { TER } from '../data/terrain.js';
import { SPOTS } from '../data/spots/index.js';
import { UHR } from '../data/tageslauf.js';
import { imFallweg, unterBaum, kreuzt } from './baumfall.js';
import { stand } from '../data/preussen/kalender.js';
import { danger } from './jobs.js';
import { eingang, zwischen, himmel, tagtakt, beiStunde } from './tageslauf.js';
import { viertel, bankAm, fuss, bisTuer } from './viertel.js';
import { houseCap } from './people.js';
import { alter } from './person.js';
import { begegnen, kreis, verwandt } from './runde.js';
import { hash2 } from '../core/rng.js';
import { nodeOf, setAnim } from './move.js';
import { imWeg } from './gasse.js';
import { hyp } from './unit.js';
import { sesshaft } from './person.js';

const HP2 = Math.PI / 2, NIX = [], IDS = Object.keys(TUN);
const HAUS = new Set(['heim', 'schankstube', 'bad', 'messe', 'essen']), GLAUBE = ['minster', 'church', 'chapel', 'abbey', 'kapellenzelt'], GLOCKE = { minster: 'bell_minster', church: 'bell_church' }; // die übrigen haben eine kleine
const UEBERALL = new Set(['heim', 'unterstand', 'kirche', 'messe', 'essen', 'richtfest']); // dafür geht man auch weiter, wenn ein Betrieb Leute sucht
const SCHAR = new Set(['burgtor']); // hier zählt, dass alle beieinander stehen, siehe sammelplatz()
const TROCKEN = new Set(['heim', 'essen', 'messe', 'schankstube']), KNEIPE = new Set(['schank', 'schankstube', 'feierabend']); // bei Regen besser als jedes Vordach
const FROH = new Set(['fair', 'wedding', 'minstrels']), KORB = ['bread', 'apple', 'cabbage', 'cheese', 'fish', 'meat'];

// ---------- Lage der Burg ----------
// dieselbe Uhr wie Stage.light(): feste Stunde, Kalender der Kampagne oder ein Lichttag je Jahreszeit
const fest = w => w.opt.hour !== undefined && w.opt.hour !== null, dunkel = h => h < MASS.tag0 || h >= MASS.tag1, nacht = (w, t) => (w.opt.tagebuch ? dunkel(stand(w.opt.tagebuch, t).stunde) : !w.opt.immertag && tagtakt(t) / BAL.SEASON >= MASS.nacht);
export const nachts = w => (fest(w) ? dunkel(w.opt.hour) : nacht(w, w.t));
// Es läutet: Nummer des laufenden Läutens und welches es ist, sonst null. Ohne Tageslauf alle LAEUTEN.sonst Takte
const lichttag = w => Math.floor((w.t + UHR.versatz) / BAL.SEASON);
function laeuten(w) {
  const { ph } = himmel(w); if (ph < 0) return w.t % LAEUTEN.sonst < MASS.kirche ? [Math.floor(w.t / LAEUTEN.sonst), LAEUTEN.uhr[0]] : null;
  const i = LAEUTEN.uhr.findIndex(([h]) => ph >= beiStunde(h) && ph < beiStunde(h) + MASS.kirche); return i < 0 ? null : [lichttag(w) * 8 + i, LAEUTEN.uhr[i]];
}
const morgen = w => { if (fest(w)) return w.t + 420; let t = w.t; while (nacht(w, t) && t < w.t + 900) t += 12; return t; };
function bestimme(w, p, k) {
  const x = w.flags.wx || {}, T = w.t, [dx, dz] = w.door(k), an = (f, b) => (f ? LAGE[b] : 0); let food = 0, glaube = false, sucht = false; for (const g of FOODS) food += p.goods[g];
  for (const b of w.blds) { if (b.pl !== p.id) continue; const d = BLD[b.t]; if (b.prog < 1) { if (d.w) sucht = true; continue; } if (d.faith && b.t !== 'shrine') glaube = true; if (d.w && b.on && b.burn <= 0 && b.ws.length < d.w) sucht = true; }
  let m = an((x.k === 'rain' || x.k === 'storm') && x.a > MASS.regen, 'regen') | an(x.k === 'snow' && x.a > MASS.regen, 'schnee') | an(nachts(w), 'nacht') | an(w.time().season === 3, 'winter');
  m |= an(p.people > 0 && (p.ration === 0 || food < BAL.RATIONS[p.ration].use * p.people), 'hunger') | an(p.pop < MASS.unmut, 'unmut') | an(p.pop < MASS.zorn, 'zorn') | an(p.pop > MASS.hoch, 'hoch');
  m |= an((p.feast && p.feast.end > T) || (p.dance && p.dance.end > T) || p.events.some(e => FROH.has(e.id)), 'fest') | an(p.joust && p.joust.end > T, 'turnier') | an(glaube && laeuten(w), 'kirche') | an(sucht, 'sucht') | an(zwischen(w, ...MASS.morgen), 'morgen') | an(zwischen(w, ...MASS.mittag), 'mittag') | an(zwischen(w, ...MASS.abend), 'abend');
  return m | an(danger(w, { pl: p.id }, dx, dz, MASS.wild) || w.near(dx, dz, MASS.gefahr).some(q => q.mil && q.pl >= 0 && !q.under && w.foe(q.pl, p.id)), 'gefahr'); // Wölfe und Strolche schrecken erst aus der Nähe
}
// Gewicht jeder Tätigkeit bei einer Lage, einmal gerechnet und behalten
const GEWICHT = new Map(), gewichte = L => {
  let G = GEWICHT.get(L); if (G) return G; G = {}; for (const id of IDS) { const t = TUN[id]; let v = t.g; for (const k in t.plus) if (L & LAGE[k]) v += t.plus[k]; for (const k in t.wenn) if (L & LAGE[k]) v *= t.wenn[k]; G[id] = v; } GEWICHT.set(L, G); return G;
};

// ---------- Orte ----------
// Alle Plätze an den eigenen fertigen Gebäuden in Weltmaß. Hängt nur an p.bver und der Karte: Ob ein Platz gerade frei, erreichbar und sicher ist, wird erst geprüft, wenn jemand hinwill.
// Die Plätze eines Gebäudes ändern sich nur mit seinem Herrn und seiner Drehung, sie hängen deshalb an ihm (b._pl). Welche davon gelten, entscheidet bei jedem Neubau der Umriss der Viertel (viertel.js): im Umkreis der Burgtür, in der Nähe eigener Häuser oder an einem Treffbau
function orte(w, p, k) {
  if (p._orte?.v === p.bver) return p._orte; const hof = `${p.id} ${k.id} ${k.rot}`, A = {}, H = [], dazu = q => (A[q.art] ||= []).push(q), tuer = w.toWorld(k, ...SPOTS.keep.door), [tx, tz] = tuer, V = viertel(w, p, k, tuer), treff = new Set(VIERTEL.treff);
  const ort = (art, key, b, o, P, V) => ({ art, key, b: b ? b.id : 0, o, P, V, x: P.find(q => q)[0], z: P.find(q => q)[1] }), welt = (b, [x, z, a, y]) => { const [X, Z] = w.toWorld(b, x, z); return w.inside(X, Z, 2) ? [X, Z, (a || 0) + b.rot * HP2, y ? b.y + y : null] : null; }, pfad = (b, L) => (L || NIX).map(([x, z]) => w.toWorld(b, x, z));
  for (const b of w.blds) {
    const Z = b.pl === p.id && b.prog >= 1 && (PLATZ[p.bauweise + ':' + b.t] || PLATZ[b.t]); if (!Z) continue; const art = `${p.id} ${p.bauweise} ${b.rot}`; if (b._pl?.hof !== art) { b._pl = []; b._pl.hof = art; Z.forEach(([art, o], i) => { const P = o.p.map(q => welt(b, q)); if (P.some(q => q)) b._pl.push(ort(art, b.id * 16 + i, b, o, P, o.drin || o.haus ? o.p.map((_, j) => pfad(b, o.wege?.[j] || o.via)) : null)); }); }
    const immer = treff.has(b.t); for (const q of b._pl) if (immer || V.gilt(q.x, q.z)) dazu(q); if (b.t === 'house') H.push(b.id);
  }
  if (p._freie?.hof !== hof) { p._freie = ufer(w, tx, tz).map((P, i) => ort('ufer', -100 - i, null, { max: 1 }, [P])); p._freie.hof = hof; ANGER.orte.forEach(([a, r], i) => { const x = Math.sin(a) * r, z = Math.cos(a) * r, P = ANGER.p.map(([e, f, g]) => { const Q = welt(k, [x + e, z + f, g]); return Q && hyp(Q[0] - tx, Q[1] - tz) <= MASS.weit ? Q : null; }); if (P.some(q => q)) p._freie.push(ort('anger', -1 - i, null, ANGER, P)); }); } p._freie.forEach(dazu);
  for (const [x, z] of V.platz) dazu(ort('anger', -1e6 - w.idx(x, z), null, DORFPLATZ, DORFPLATZ.p.map(([e, f, g]) => [x + e, z + f, g, null]))); // Der Schlüssel ist die Kachel: Er bleibt derselbe, wenn anderswo gebaut wird
  return (p._orte = { v: p.bver, A, H, Q: V.Q });
}
// Angelplätze: trockene Kachel, davor zwei Kacheln Wasser. Die Karte ändert sich nicht, einmal suchen genügt
function ufer(w, tx, tz) {
  const N = w.N, ter = w.map.ter, nass = (x, z) => w.inside(x, z) && (ter[z * N + x] === TER.DEEP || ter[z * N + x] === TER.SHALLOW), U = []; for (let z = (tz - 22) | 0; z < tz + 22 && U.length < 6; z++) for (let x = (tx - 22) | 0; x < tx + 22; x++) {
    if (!w.inside(x, z, 3) || nass(x, z) || U.some(q => hyp(q[0] - x, q[1] - z) < 6)) continue; for (const [a, c] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) if (nass(x + a, z + c) && nass(x + 2 * a, z + 2 * c)) { U.push([x + 0.5 + a * 0.3, z + 0.5 + c * 0.3, Math.atan2(a, c)]); break; }
  } return U;
}
// Orte, die kommen und gehen: neue Bauten, Bäume für ein Nickerchen im Schatten oder drei Leute im Regen
const BAUM = { max: 3, g: 0.5 };
const LAUFEND = {
  neubau: (w, u, p) => { const L = []; for (const b of w.blds) if (b.pl === p.id && !b.att && !b.gone && w.t - b.born < MASS.neubau && b.w * b.d > 3 && b.born > 0) { const q = neubau(w, b); if (q) L.push(q); } return L; },
  baum: (w, u, p) => { // nur Bäume in Rufweite, dafür genügt ein Blick auf die Kacheln ringsum
    const k = w.bld(p.keep), N = w.N, L = [], X = u.x | 0, Z = u.z | 0; for (let z = Math.max(2, Z - 9); z <= Math.min(N - 3, Z + 9); z++) for (let x = Math.max(2, X - 9); x <= Math.min(N - 3, X + 9); x++) { const j = w.treeAt[z * N + x]; if (j < 0) continue; const t = w.trees[j], e = hyp(t.x - k.cx, t.z - k.cz); if (t.g < 0.85 || e < 7 || e > MASS.weit || t.r && w.unit(t.r)) continue; /* den fällt gleich jemand */ const a = Math.atan2(k.cx - t.x, k.cz - t.z); L.push({ art: 'baum', key: -1000 - t.id, b: 0, o: BAUM, P: [0, 1.5, -1.5].map(v => [t.x + Math.sin(a + v) * 0.68, t.z + Math.cos(a + v) * 0.68, a + v]), x: t.x, z: t.z }); } return L;
  },
};
const siteKey = b => b.id * 16 + 15;
const visitorSpots = [[-0.45, 0], [0.45, 0], [-1.3, 0.15], [1.3, 0.15], [0, 0.85]];
function neubau(w, b) {
  const jobs = b.site ? b.site.workers.map(id => w.unit(id)?.siteJob).filter(Boolean) : [];
  const work = b.site ? jobs.concat(b.site.drops) : [];
  if (b.site && !work.length) return null;
  const sides = work.map(j => j.tx < b.x ? 3 : j.tx >= b.x + b.w ? 1 : j.tz < b.z ? 2 : 0);
  const P = [];
  // Keep reservation indices stable even when a new delivery blocks one side.
  for (const turn of b.site ? [0, 2, 1, 3] : [0]) {
    const rot = (b.rot + turn) % 4;
    if (sides.includes(rot)) { P.length += visitorSpots.length; continue; }
    const depth = (rot % 2 ? b.w : b.d) / 2 + 1.05;
    const face = { cx: b.cx, cz: b.cz, rot };
    for (const [a, c] of visitorSpots) {
      const offset = turn === 2 ? -a : a;
      const [x, z] = w.toWorld(face, offset, depth + c);
      const edge = w.idx(...w.toWorld(face, offset, depth - 0.55));
      const i = w.idx(x, z);
      if (!w.inside(x, z, 1) || w.wk[edge] || w.occ[edge] || w.moat[i] || w.pitch[i] || jobs.some(j => onSupplyRoute(j, x, z))) {
        P.push(null);
        continue;
      }
      P.push([x, z, Math.atan2(b.cx - x, b.cz - z)]);
    }
  }
  const first = P.find(Boolean);
  return first && { art: 'neubau', key: siteKey(b), b: b.id, o: { max: 5 }, P, x: first[0], z: first[1] };
}
function onSupplyRoute(j, x, z) {
  if (!j.store) return hyp(x - j.tx, z - j.tz) < 1.3;
  const dx = j.x - j.tx, dz = j.z - j.tz;
  const t = Math.max(0, Math.min(1, ((x - j.tx) * dx + (z - j.tz) * dz) / (dx * dx + dz * dz || 1)));
  return hyp(x - j.tx - dx * t, z - j.tz - dz * t) < 1.3;
}

// Bedingungen am Gebäude: gefeilscht wird nur beim Händler, zugesehen nur, wo gearbeitet wird
const BRAUCHT = {
  vorrat: (w, p) => { let n = 0; for (const g of FOODS) n += p.goods[g]; return n > 10; }, offen: (w, p, b) => b.ws.length > 0, arbeit: (w, p, b) => b.ws.length > 0 && w.t - b.act < 90, bier: (w, p, b) => b.ale > 0.1 && b.ws.length > 0,
  truppe: (w, p, b) => w.near(b.cx, b.cz, 9).some(q => q.mil && q.pl === p.id && q.u !== 'lord'), gefangen: (w, p, b) => (b.held || 0) > 0,
};

// ---------- Wer ist wo ----------
const zahl = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
export const marke = u => { const q = u.q; if (q) for (let i = 0; i < q.length; i++) if (q[i][6] !== undefined) return q[i]; return null; };
// für die Anzeige: „hält einen Schwatz“, unterwegs „geht auf einen Schwatz“. Auch zwischen zwei Tätigkeiten wartet niemand bloß auf Arbeit
const DAZWISCHEN = { hide: 'hat sich versteckt', go: 'macht sich auf den Weg', in: 'macht sich auf den Weg', do: 'vertreibt sich die Zeit' };
export const taetigkeit = u => { if (u.job || u.u !== 'civ') return ''; const s = marke(u), id = s && s[6]; if (id === 'kurzschwatz') return 'wechselt ein paar Worte'; return s ? (u.carry && u.carry !== 'eimer' ? TRAEGT[id] : (u.q[0] === s && !(id === 'wasser' && !s[4])) || !HIN[id] ? TUN[id]?.n : HIN[id]) || '' : DAZWISCHEN[u.q?.[0]?.[0]] || 'sieht sich um'; };
const ohneArbeit = (u, pl) => u.u === 'civ' && u.pl === pl && !u.job && !u.leave && !u.crim && !u.sick && !u.rm && u.hp > 0;
export const darfMitgehen = (w, u, pl) => ohneArbeit(u, pl) && !u.inside && !u.inb && !u.carry && u.kind !== 'oxcart' && !(u.scare > w.t) && !u.pause && !(u.pauseT > w.t) && !(u.wait > w.t) && !u.siteJob;
function leute(w, p) {
  let B = p._leute;
  if (B && B.t === w.t) return B;
  if (!B) B = p._leute = { t: -1, ort: new Map(), ortLeute: new Map(), was: new Map(), tun: {}, frei: [], ziel: [] };
  B.t = w.t; B.ort.clear(); B.ortLeute.clear(); B.was.clear(); B.tun = {}; B.frei.length = 0; B.ziel.length = 0;
  for (const u of w.units) if (u.u === 'civ' && u.pl === p.id && (u.pauseT > w.t || ohneArbeit(u, p.id))) { if (!(u.pauseT > w.t) && u.pause !== 'fest' && u.pause !== 'braut') B.frei.push(u); let id = '', zx = u.x, zz = u.z; /* wer Feierabend hat, sitzt auch auf einem Platz (mitmachen). Wer löscht, feiert oder trauert (u.pause), lässt sich nicht wegrufen */ for (const s of u.q) if (s[0] === 'go' || s[0] === 'in') { zx = s[1]; zz = s[2]; } else if (s[6] !== undefined) { if (s[4]) { if (s[0] !== 'hide') B.ziel.push([zx, zz, s[4], u.id]); B.ort.set(s[4], (B.ort.get(s[4]) || 0) | 1 << s[5]); let L = B.ortLeute.get(s[4]); if (!L) B.ortLeute.set(s[4], L = []); L.push(u); B.was.set(s[4], s[6]); } if (!id) B.tun[id = s[6]] = (B.tun[id] || 0) + 1; } else if (s[0] === 'do' && u.pause === 'mahl') { B.ziel.push([zx, zz, 0, u.id]); break; } /* wer an seinem Betrieb isst oder dazu gerade Platz nimmt */ }
  return B;
}
const buche = (B, q, i, id) => { if (!q.o.haus) B.ziel.push([q.P[i][0], q.P[i][1], q.key, 0]); B.ort.set(q.key, (B.ort.get(q.key) || 0) | 1 << i); B.was.set(q.key, id); B.tun[id] = (B.tun[id] || 0) + 1; };

// Eben erst hingesetzt oder hingekniet, oder die letzten Schritte dorthin: Den holt man nicht gleich wieder weg
const RUHT = new Set(['sit', 'sitzbrot', 'sitzkrug', 'sitzred', 'sitzhorch', 'sitzwarm', 'sitzklatsch', 'sew', 'pray', 'sleep']);
const seit = (w, u, o) => (u.hier?.[0] === o[4] ? w.t - u.hier[1] : 0);
function frisch(w, u) { const o = u.q[0]; if (!o || u.inside) return false; if (o[0] === 'do') return RUHT.has(o[1]) && !!o[4] && seit(w, u, o) < SITZT.ruhe; const i = u.q.findIndex(s => s[6] !== undefined), s = u.q[i], z = u.q[i - 1]; return i > 0 && s[0] === 'do' && RUHT.has(s[1]) && z[0] === 'in' && hyp(z[1] - u.x, z[2] - u.z) < SITZT.gleich; }
// Bis der Letzte im Wirtshaus heimgeschickt wird: so viele Takte Weg darf man dorthin noch haben
const nochBier = w => { const { ph } = himmel(w); return ph < 0 ? 1e9 : ph < beiStunde(ZECHE.heim) ? beiStunde(ZECHE.heim) - ph - ZECHE.sitzt : -1; };

// ---------- Heimweg ----------
// Takte, bis er im Bett liegen soll. Tagsüber und ohne Tageslauf: noch ewig, tief in der Nacht: unter null
const EWIG = 1e9, bisBett = (w, u) => { const { ph } = himmel(w); return ph < beiStunde(HEIM.ab) || ph >= beiStunde(4.4) ? EWIG : beiStunde(HEIM.um + hash2(u.id, lichttag(w), 11) * HEIM.streut) - ph; };
// Sein Haus. Wer keines hat, schlüpft unter, wo er gerade ist (suche), für den gibt es keinen Heimweg
const bett = (w, u, O) => (u.heim && O.A.stube?.some(q => q.b === u.heim) ? w.bld(u.heim) : null);
const woIst = (w, u) => { const b = (u.inside || u.inb) && w.bld(u.inside || u.inb); return b && w.nav.solid[w.idx(u.x, u.z)] ? w.idx(...w.door(b)) : w.idx(u.x, u.z); };
// Reichen `rest` Takte für den Heimweg von der Kachel i zum Haus b? Die Karte der Wege braucht es nur, wenn die Luftlinie es nicht schon entscheidet
function schafft(w, b, pl, i, rest) {
  if (!b) return rest > HEIM.nah * 4; const [x, z] = w.door(b), d = hyp(i % w.N + 0.5 - x, ((i / w.N) | 0) + 0.5 - z) * HEIM.je; if (d > rest) return false; if (d * 4 + 60 < rest) return true;
  const v = bisTuer(w, b, pl)(i); return v < 99 || w.nav.reach(i, w.idx(x, z), pl) ? v * HEIM.je <= rest : rest > 0; // ausgesperrt: Dann zählt der Weg nicht
}
const mussHeim = (w, u, O) => { const rest = bisBett(w, u); return rest < EWIG && !schafft(w, bett(w, u, O), u.pl, woIst(w, u), rest - 12); };
// Es wird spät: Einer nach dem anderen steht auf und geht heim, wer weit weg wohnt, zuerst. Am Burgfeuer bleiben ein paar bis zum Morgen
function heimwaerts(w) {
  const { ph } = himmel(w); if (ph < beiStunde(HEIM.ab) || ph >= beiStunde(4.4)) return;
  for (const u of w.units) {
    if ((w.t + u.id) % 12 || u.u !== 'civ' || u.carry || u.scare > w.t || u.pauseT > w.t || u.wait > w.t || !ohneArbeit(u, u.pl)) continue; const p = w.pl[u.pl], k = p?.keep && p.musse && w.bld(p.keep); if (!k || p.musse.l & (LAGE.gefahr | LAGE.regen)) continue; // im Regen und bei Gefahr gilt anderes (regie)
    const s = marke(u), id = s?.[6]; if (!s || id === 'heim' || id === 'feuer' || id === 'aufstehen' || id === 'essen' || !u.inside && !u.path && u.q[0][0] !== 'do') continue; const O = orte(w, p, k); if (!mussHeim(w, u, O)) continue;
    if (u.inside) { if (u.q[0][0] === 'hide' && u.q[0][2] > w.t + 1) u.q[0][2] = w.t; continue; } // draußen vor der Tür fragt musse() weiter
    const B = leute(w, p), L = p.musse.l, F = suche(w, u, p, 'heim', O, B, L); if (F) { loese(w, u, L, B); plane(w, u, p, 'heim', F, O, B, L, true); }
  }
}

// ---------- Suchen ----------
const faesst = (w, q) => (q.art === 'stube' ? Math.max(q.o.max, houseCap(w.bld(q.b))) : q.o.max || 5); // in der Stube ist Platz für jeden, der dort sein Bett hat. Sonst müssten die Letzten abends quer durchs Dorf in ein fremdes Haus
const SAUBER = new Set(['tuer', 'brunnen', 'anger', 'bank', 'hof']); // neben einem Unrathaufen steht und sitzt niemand gern
const start = (w, u) => { const b = u.inb && w.bld(u.inb); if (b && BLD[b.t].walk === 'block') return w.idx(...w.door(b)); const a = nodeOf(w, u); return u.up || w.nav.pass(a, u.pl) ? a : w.nav.nearest(u.x, u.z, u.pl, -1, 6); };
function frei(w, u, p, q, i, a) {
  const P = q.P[q.o.haus ? 0 : i]; if (!P) return false; const n = w.nav, [x, z] = P, b = q.b && w.bld(q.b), haus = q.o.haus || q.o.drin, [ex, ez] = haus ? w.door(b) : P, t = w.idx(ex, ez);
  if (q.art === 'burgtor' && p.feast) {
    const { table } = tableArea(w, p);
    if (table && hyp(x - table.x, z - table.z) < 2.4) return false;
  }
  if (haus || q.o.tor ? !n.pass(t, u.pl) : n.solid[t] !== 0 || w.wk[t] || w.treeAt[t] >= 0 && q.art !== 'baum' || (w.occ[t] && w.occ[t] !== q.b) || imWeg(w, q, t) || (!haus && unterBaum(w, x, z))) return false; if (q.art === 'bank' && !bankAm(w, b) || SAUBER.has(q.art) && w.waste.some(h => hyp(h.x - x, h.z - z) < 1.4)) return false; if (a < 0) return false; const c = n.comp.get(w.pl[u.pl].team); if ((w.t < 3 || c && !c.bad) && !n.reach(a, t, u.pl)) return false; // beim Start wird man an seinen Platz gesetzt, er darf keine zugebaute Lücke sein. Sonst: wird gerade umgebaut, entscheidet später die Wegsuche: neue Gebietskarten nur dafür wären zu teuer
  if (!q.o.haus && !SCHAR.has(q.art)) for (const [X, Z, key, wer] of leute(w, p).ziel) if (key !== q.key && wer !== u.id && Math.abs(X - x) < 0.45 && Math.abs(Z - z) < 0.45) return false; // zwei Orte überschneiden sich, und auf dem anderen hat schon einer Platz genommen oder ist dorthin unterwegs
  if (!q.o.haus) { if (w.someNear(x, z, SCHAR.has(q.art) ? ABSEITS : 0.42, c => c !== u && !c.path && !c.inside && (c.mil || hyp(c.x - x, c.z - z) < 0.42))) return false; if (w.t < 3) for (const c of leute(w, p).frei) if (c !== u && !c.inside && hyp(c.x - x, c.z - z) < 0.42) return false; } // beim Start stehen die eben Versetzten noch nicht im Gitter der Welt
  return !p.musse.f || !danger(w, u, ex, ez, MASS.sicher);
}
// One transient venue per keep. Only the normal leisure orders survive a save.
const TABLE = -50;
function tableArea(w, p) {
  if (p._table?.tick === w.t) return p._table;
  const table = feastTable(w, p);
  const spots = [];
  if (table && !w.bld(p.keep).burn) {
    const face = { cx: table.x, cz: table.z, rot: table.rot };
    const doors = w.blds.filter(b => !b.att && hyp(b.cx - table.x, b.cz - table.z) < 10).map(b => w.door(b));
    for (const offset of [-0.5, 0.5, -1.5, 1.5]) for (const side of [-1, 1]) {
      const [x, z] = w.toWorld(face, offset, side), index = w.idx(x, z);
      const busy = w.trail[index] > 90 || w.map.ter[index] === TER.DIRT ||
        doors.some(([dx, dz]) => hyp(x - dx, z - dz) < 1.6);
      spots.push(busy ? null : [x, z, table.rot * HP2 + (side > 0 ? Math.PI : 0)]);
    }
  }
  return (p._table = { tick: w.t, table, spots });
}

function tableVisit(w, u, p, B, P) {
  if (u.wait > w.t || u.scare > w.t || u.pauseT > w.t || u.carry || u.job || u.up || u.inside || w.t < 3) return null;
  // The initial call may interrupt idle chatter. Later visitors choose at their next break.
  if (u.q.length && (u.q[0][0] !== 'do' || p.feastT == null || w.t - p.feastT > MASS.takt)) return null;
  const mask = B.ort.get(TABLE) || 0;
  if (zahl(mask) >= MASS.tableGuests || p.feast.end - w.t < MASS.takt) return null;
  const a = start(w, u);
  if (a < 0) return null;
  const door = w.idx(...w.door(w.bld(p.keep)));
  const ax = a % w.N + 0.5, az = Math.floor(a / w.N) + 0.5;
  const q = { key: TABLE, b: p.keep, art: 'table', o: {}, P };
  for (let i = 0; i < P.length; i++) {
    if (!P[i] || mask >> i & 1) continue;
    const [x, z, yaw] = P[i], target = w.idx(x, z);
    // Approach from this side, never aim across the tabletop.
    if ((ax - x) * Math.sin(yaw) + (az - z) * Math.cos(yaw) > 0.5) continue;
    if (hyp(u.x - x, u.z - z) > MASS.nah || !frei(w, u, p, q, i, a)) continue;
    if (!w.nav.reach(a, target, p.id) || !w.nav.reach(door, target, p.id)) continue;
    return [q, i];
  }
  return null;
}

export function checkTableVisit(w, u, p) {
  const last = u.q[u.q.length - 1];
  if (last?.[4] !== TABLE) return;
  if (!p.alarm && p.feast?.end > w.t && w.t % 10 && u.q[0][0] !== 'in') return;
  const spot = !p.alarm && tableArea(w, p).spots[last[5]];
  if (spot && w.idx(spot[0], spot[1]) === last[7]) return;
  u.q = [];
  u.path = null;
  setAnim(w, u, 'idle');
}

// Ein Auflauf braucht Platz für viele: Genommen wird die Stelle vor der Burg, an der die meisten unter sich sind, lieber nah an der Tür, und wo schon welche stehen, stellt man sich dazu.
// Zwischen der Besatzung ginge jeder unter, und wo eine Mauer den Blick auf die Burgtür versperrt, versammelt sich auch niemand
const ABSEITS = 0.9; // so weit bleibt man von einem Soldaten weg
function sammelplatz(w, p, L, B, id) {
  const [a, lo, hi] = TUN[id].ruf, soll = Math.min(Math.max(Math.ceil(B.frei.length * a), lo), hi); let best = null, bs = 0, voll = false; B.vorplatz ||= stellen(w, p, L || NIX); // was frei ist, wird je Takt nur einmal nachgesehen
  for (const v of B.vorplatz) { const m = B.ort.get(v.q.key) || 0, k = zahl(v.m & ~m), da = zahl(m); if (!k) { if (da >= lo) voll = true; continue; } const s = Math.min(k + da, soll) - 0.5 * v.r + (da ? 1.5 + 0.3 * da : 0); if (!best || s > bs) { bs = s; best = v.q; } } return voll && !B.ort.get(best?.key) ? null : best; // ist die eine Stelle voll, macht niemand für sich allein eine zweite auf
}
// Je Stelle die brauchbaren Plätze (m, ein Bit je Platz) und ihr mittlerer Abstand zur Burgtür (r)
function stellen(w, p, L) {
  const [dx, dz] = w.door(w.bld(p.keep)), n = w.nav, S = w.near(dx, dz, 12).filter(c => c.mil && !c.path && !c.up && !c.under);
  const eng = (x, z) => { for (let i = 0; i < S.length; i++) { const a = S[i].x - x, b = S[i].z - z; if (a * a + b * b < ABSEITS * ABSEITS) return true; } return false; };
  return L.map(q => { let m = 0, k = 0, r = 0; q.P.forEach((P, i) => { if (!P) return; const [x, z] = P, t = w.idx(x, z); if (n.solid[t] || w.wk[t] || w.occ[t] || w.treeAt[t] >= 0 || eng(x, z) || !sicht(w, p, x, z, dx, dz)) return; m |= 1 << i; k++; r += hyp(x - dx, z - dz); }); return { q, m, r: k ? r / k : 0 }; }).filter(v => v.m);
}
const sicht = (w, p, x, z, X, Z) => { const n = Math.ceil(hyp(X - x, Z - z) * 1.6); for (let i = 1; i < n; i++) { const t = w.idx(x + (X - x) * i / n, z + (Z - z) * i / n); if (w.wk[t] || w.moat[t] || (w.occ[t] && w.occ[t] !== p.keep && w.nav.solid[t] === 1)) return false; } return true; };
// Ort und Platz für eine Tätigkeit: nah vor fern, und wo Gesellschaft zählt, dorthin, wo schon jemand wartet. nur: genau dieser Ort
const STEHT = new Set(TUN.schwatz.wo), FAM_ORT = new Set(['schwatz', 'bank', 'mittag', 'brotzeit', 'schank']), CQ = [], CS = [], CN = []; // Kandidaten der laufenden Suche: Ort, Gewicht, Leute dort
function suche(w, u, p, id, O, B, L, nur, nach) { // nach: Haus, in das er danach schlafen geht, wenn es nicht das eigene ist
  if (id === 'festmahl' && p.feast) {
    if (p.alarm) return null;
    const { spots } = tableArea(w, p);
    const visit = spots.length && tableVisit(w, u, p, B, spots);
    if (visit) return visit;
  }
  const t = TUN[id], weit = L & LAGE.sucht && w.t > 2 && !UEBERALL.has(id) ? MASS.nah : 99, mein = u.heim ? w.bld(u.heim) : null, daheim = (x, r) => !!mein && hyp(x.x - mein.cx, x.z - mein.cz) <= r, [tx, tz] = w.door(w.bld(p.keep)); let sum = 0, voll = 0, leer = 0, z = 0; const fort = u.sz > w.t; // eben erst verabschiedet: nicht gleich wieder derselbe Fleck
  const F = nur || id === 'heim' || id === 'essen' ? null : zuFuss(w, u), bier = KNEIPE.has(id) ? nochBier(w) : 0, rest = nur || id === 'heim' || id === 'essen' || id === 'unterstand' ? EWIG : bisBett(w, u), spaet = rest < EWIG && himmel(w).ph >= beiStunde(HEIM.spaet) ? HEIM.nah * HEIM.je : EWIG, ruht = rest < EWIG ? nach || bett(w, u, O) : null;
  const pruef = q => {
    const m = B.ort.get(q.key) || 0, n = m ? zahl(m) : 0; if (n >= faesst(w, q) || (n && q.o.einig && B.was.get(q.key) !== id)) return; const d = hyp(q.x - u.x, q.z - u.z); if (fort && d < 2.6 && STEHT.has(q.art)) return; if (d > weit && !daheim(q, weit) && (hyp(q.x - tx, q.z - tz) > weit || hyp(u.x - tx, u.z - tz) < weit)) return; /* wer noch auf der Straße ist, sucht sich gleich etwas nahe der Burg */ const b = q.b ? w.bld(q.b) : null; if (q.b && (!b || b.burn > 0 || !b.on) || (t.braucht && !BRAUCHT[t.braucht](w, p, b)) || (id === 'wasser' && mein && !daheim(q, EIMER))) return;
    const fam = n && FAM_ORT.has(id) && B.ortLeute.get(q.key)?.some(c => c !== u && verwandt(u, c)) ? 2.8 : 1;
    const fern = F ? F(q, d) : d; if (bier && fern * 6 > bier || rest < EWIG && (id === 'feuer' ? fern * HEIM.je > Math.max(rest, HEIM.lohnt) : !schafft(w, ruht, u.pl, kachel(w, q), Math.min(spaet, rest - fern * HEIM.je - HEIM.lohnt * (t.dann ? 3 : 1))))) return; const s = (q.o.g || 1) * fam * (daheim(q, VIERTEL.haus) ? VIERTEL.lockt : 1) * (t.paar && n ? [0, 6, 1.2, 0.6, 0.35][n] || 0.3 : 1) / (5 + fern) ** 2; CQ[z] = q; CS[z] = s; CN[z++] = n; if (n) voll += s; else leer += s;
  };
  if (nur) pruef(nur); else if (SCHAR.has(t.wo[0])) { const Z = (B.tun[id] || 0) < t.ruf[2] && sammelplatz(w, p, O.A[t.wo[0]], B, id); if (Z) pruef(Z); } else if (id === 'heim' || id === 'essen') { const S = O.A.stube; if (S) { const H = u.heim && sesshaft(w, p) && S.find(q => q.b === u.heim); if (H) pruef(H); if (!z) { const f = zuFuss(w, u); for (const q of S.map(q => [f(q, hyp(q.x - u.x, q.z - u.z)), q]).sort((a, b) => a[0] - b[0] || a[1].b - b[1].b)) { pruef(q[1]); if (z > 1) break; } } } } // jeder hat sein Haus und bleibt ihm treu; ist es voll oder hat er keines, tut es das nächste, in dem noch Platz ist
  else for (const art of t.wo) { const L = LAUFEND[art] ? LAUFEND[art](w, u, p) : O.A[art]; if (L) for (let i = 0; i < L.length; i++) pruef(L[i]); } if (!z) return null;
  if (t.paar && voll > 0 && leer > 0) { const f = 0.2 * voll / leer; for (let i = 0; i < z; i++) if (!CN[i]) CS[i] *= f; } for (let i = 0; i < z; i++) sum += CS[i]; const a = start(w, u); // allein fängt nur jeder Sechste etwas Neues an, die übrigen gesellen sich dazu
  for (let v = 0; v < 5 && sum > 1e-9; v++) { let r = w.rng.next() * sum, k = 0; while (k < z - 1 && (r -= CS[k]) > 0) k++; const q = CQ[k], m = B.ort.get(q.key) || 0; for (let i = 0, e = q.o.haus ? faesst(w, q) : q.P.length; i < e; i++) if (!(m >> i & 1) && frei(w, u, p, q, i, a)) return [q, i]; sum -= CS[k]; CS[k] = 0; }
  return null;
}
// Was um die Ecke liegt, lockt mehr als das andere Ende der Burg: 1 daneben, die Hälfte auf sieben Kacheln
function naehe(w, u, t, O) { let m = 1e9; const F = zuFuss(w, u); for (const a of t.wo) { const L = O.A[a]; if (L) for (let i = 0; i < L.length; i++) { const d = hyp(L[i].x - u.x, L[i].z - u.z), e = d < m ? F(L[i], d) : d; if (e < m) m = e; } } return m > 1e8 ? 0.6 : 7 / (7 + m); }
// Kacheln Weg von hier zu einem Ort, dessen Luftlinie d man schon kennt. Jenseits von UMKREIS wird geschätzt: Dort ist es weit, oder man müsste außen herum
const UMKREIS = 24, kachel = (w, q) => (q.b && (q.o.drin || q.o.haus) ? w.idx(...w.door(w.bld(q.b))) : w.idx(q.x, q.z)); // nie merken: Wird vor der Tür gebaut, tritt man woanders ein
function zuFuss(w, u) { const a = start(w, u); if (a < 0) return (q, d) => d; const f = fuss(w, a, u.pl, UMKREIS); return (q, d) => { const v = f(kachel(w, q)); return v < 99 ? v : d * 1.4 + 12; }; }

// ---------- Planen: aus Tätigkeit und Platz wird eine Schrittliste ----------
const geh = (x, z, lauf) => (lauf ? ['go', x, z, lauf] : ['go', x, z]);
// n Ticks lang etwas tun, nie zweimal hintereinander dasselbe. Hinten an jedem Schritt die Marke
const tue = (R, Q, T, n, yaw, key, i, id) => { let alt = null; while (n > 0) { const s = T.length > 1 ? R.weighted(T, e => (e === alt ? 0 : e[3])) : T[0], k = R.int(s[1], s[2]); Q.push(['do', s[0], k, yaw + R.range(-0.12, 0.12), key, i, id]); n -= k; alt = s; } };
function plane(w, u, ...r) { schritte(w, u, ...r); if (w.t < 3) versetze(w, u); }
function schritte(w, u, p, id, [q, i], O, B, L, allein) {
  const t = TUN[id], [x, z, yaw, y = null] = q.P[q.o.haus ? 0 : i], Q = u.q, lauf = L & (LAGE.regen | LAGE.gefahr) ? 1.3 : 0, b = q.b ? w.bld(q.b) : null; u.hier = 0; const V = q.V?.[q.o.haus ? 0 : i] || NIX, R = w.rng; buche(B, q, i, id);
  if (q.o.haus) { const [ex, ez] = w.door(b), bis = L & LAGE.gefahr ? w.t + 120 + R.int(120) : id === 'heim' && L & LAGE.nacht ? morgen(w) + (b.t === 'house' ? Math.floor(hash2(b.id, lichttag(w), 3) * 50) + i * MORGENS.abstand : R.int(180)) : w.t + R.int(...t.dauer); const E = eingang(w, b); if (t.einmal) satt(w, u); Q.push(geh(ex, ez, lauf)); for (const [a, c, y = null] of E) Q.push(['in', a, c, null, y, q.b]); Q.push(['hide', q.b, bis, L & LAGE.gefahr ? 0 : 1, q.key, i, id], ['in', E[0][0], E[0][1], null, null, q.b]); /* durch die Tür des Modells hinein und wieder heraus */ if (id === 'messe' && i % 8 === 0 && b.ws?.length) Q.splice(-1, 0, ['bless', LAEUTEN.haelt]); /* der Segen gilt allen, die mit ihm in den Bänken sitzen */ if (id === 'heim' && L & LAGE.nacht) aufstehen(w, u, b, Q, i); return; }
  if (q.o.drin) { if (u.inb !== q.b) Q.push(geh(...w.door(b), lauf)); for (const [a, c] of V) Q.push(['in', a, c, null, null, q.b]); Q.push(['in', x, z, yaw, y, q.b]); } else { const s = q.art === 'bank' ? 0.015 : 0.05; Q.push(geh(x, z, lauf), ['in', x + R.range(-s, s), z + R.range(-s, s), yaw, null, 0]); } // auf der Bank sitzen zwei nebeneinander, da ist kein Platz für Ungenaues
  if (q.key === TABLE) {
    Q.push(['do', R.chance(0.5) ? 'drink' : 'talk', R.int(...MASS.tableVisit), yaw, TABLE, i, id, w.idx(x, z)]);
    return;
  }
  if (id === 'richtfest') { feier(w, b, Q, yaw, q.key, i, x, z, u, B.tun.richtfest === 1); return; } if (t.einmal) satt(w, u); if (id === 'wasser' && w.t > 2) eimer(w, u, O, Q, q);
  const sitzt = SITZBANK.has(q.art), sitztRunde = t.runde === 4 || (t.runde === 3 && !(t.ab != null && i >= t.ab)), T = t.runde && t.runde < 3 ? RUHE : t.tun2 && i >= t.ab ? t.tun2 : sitzt ? imSitzen(t) : t.tun, eta = 6 * hyp(x - u.x, z - u.z), mit = t.paar ? runde(B, u, q, eta + 90) : 0; let rest = R.range(t.dauer[0], t.dauer[1]);
  if (mit) rest = Math.min(Math.max(mit - eta, 70), t.dauer[1] * 1.3); else if (t.paar && (!t.runde || t.runde >= 3)) { const n = R.int(24, 44); Q.push(['do', sitzt || sitztRunde ? 'sit' : 'idle', n, yaw, q.key, i, id]); rest -= n; } // zusammen aufhören; wer zuerst da ist, sieht sich erst einmal um. Auf einer Bank steht dabei niemand: Die Bohle ginge ihm durch die Beine
  if (id === 'schwatz') u.sz = w.t + Math.round(eta + rest) + RUNDE.genug;
  if (id === 'schank') { const n = R.int(20, 60); Q.push(['do', 'sit', n, yaw, q.key, i, id]); rest = Math.max(rest - n, SITZT.ruhe); } // der Wirt muss erst einschenken
  const start = Q.length;
  if (t.runde >= 3) {
    let n = rest, gesamt = 0, alt = null;
    while (n > 0) { const s = T.length > 1 ? R.weighted(T, e => (e === alt ? 0 : e[3])) : T[0], k = R.int(s[1], s[2]); gesamt += k; n -= k; alt = s; }
    Q.push(['do', sitztRunde ? 'sit' : 'idle', Math.max(6, Math.round(gesamt || rest)), yaw, q.key, i, id]);
  } else if (t.runde) Q.push(['do', 'idle', Math.max(6, Math.round(rest)), yaw, q.key, i, id]);
  else tue(R, Q, T, rest, yaw, q.key, i, id); // in der Runde bestimmt js/sim/runde.js, wer redet
  // Erst am freien Platz durchatmen. Die Pause kommt aus der Zeit vor Ort,
  // so bleiben Wege, Verabredungen und die Zahl der Zufallszüge unverändert.
  if (!lauf && !u.job && !sitzt && w.t > 2 && sesshaft(w, p) && ['fegen', 'angeln', 'nickerchen', 'naehen'].includes(id)) {
    const [kurz, lang] = MASS.ankommen, n = Math.round(kurz + (lang - kurz) * (1 - u.sd));
    if (Q[start]?.[2] > 2 * n && Q[start][1] !== 'idle') {
      Q[start][2] -= n;
      Q.splice(start, 0, ['do', 'idle', n, yaw, q.key, i, id]);
    }
  }
  if (id === 'kirche' && i % 3 === 0 && b?.ws?.length) Q.push(['bless', LAEUTEN.haelt]); // Segen nach der Andacht, einmal je Woche: draußen für die Knienden, bei Regen drinnen (oben). Früher bekam ihn der Pulk am Feuer im Vorbeigehen; verstreut gingen sonst viele leer aus, und der Glaube sänke nur, weil die Leute etwas zu tun haben. So bleibt er, wo er vorher war
  for (let j = V.length - 1; j >= 0; j--) Q.push(['in', V[j][0], V[j][1], null, null, q.b]); if (t.dann) DANN[t.dann]?.(w, u, p, id, O, i);
  if (t.paar && !mit && !allein) hole(w, u, p, id, q, O, B, L);
}
// Auch wer Arbeit hat, setzt sich nach Feierabend dazu (tageslauf.js): Schritte für eine Tätigkeit, höchstens n Takte lang, oder null, wenn kein Platz ist
export function mitmachen(w, u, p, id, n, nach) {
  const k = p && w.bld(p.keep); if (!k || w.opt.musse === false) return null; const O = orte(w, p, k), B = leute(w, p), L = (p.musse?.l || 0) & ~LAGE.sucht, F = suche(w, u, p, id, O, B, L, null, nach); if (!F) return null; if (nach && KNEIPE.has(id)) { n = Math.min(n, Math.floor(bisBett(w, u) - bisTuer(w, nach, u.pl)(kachel(w, F[0])) * HEIM.je)); if (n < HEIM.lohnt) return null; } const alt = u.q, S = []; u.q = []; schritte(w, u, p, id, F, O, B, L, true); const neu = u.q; u.q = alt;
  let da = 0; for (const s of neu) { if (s[0] === 'hide') { s[2] = w.t + n; da = n; } else if (s[0] === 'do') { if (da >= n) continue; s[2] = Math.max(6, Math.min(s[2], n - da)); da += s[2]; } S.push(s); } const letzt = S.findLastIndex(s => s[0] === 'do'); if (letzt >= 0 && da < n) S[letzt][2] += n - da; return S;
}
// Beginnt die Partie, sind alle schon bei der Sache, statt als Pulk aus dem Burgtor zu strömen: gleich ans Ende des Wegs, der ist ja geprüft
function versetze(w, u) { let i = 0; while (i < u.q.length && (u.q[i][0] === 'go' || u.q[i][0] === 'in')) i++; const s = u.q[i - 1]; if (s?.[0] !== 'in' || u.inb || u.up) return; u.x = u.ox = s[1]; u.z = u.oz = s[2]; u.y = u.oy = s[4] ?? w.hAt(u.x, u.z); if (typeof s[3] === 'number') u.yaw = s[3]; u.q.splice(0, i - 1); }
// Wer schon am Ort ist, bleibt noch mindestens n Ticks, statt dem, der gerade kommt, im Weggehen zuzunicken. Rückgabe: so lange dauert die Runde noch, 0 = niemand da
function runde(B, u, q, n) {
  let max = 0; for (const c of B.frei) if (c !== u && !c.inside) { let sum = 0, l = null; for (const s of c.q) if (s[4] === q.key && s[0] === 'do') { sum += s[2]; l = s; } if (!l) continue; if (sum < n && !l[7] && sum > RUNDE.gruss) { /* wer schon winkt, geht auch */ const m = Math.round(Math.min(n - sum, 130)); l[2] += m; if (c.sz) c.sz += m; l[7] = 1; sum = n; } if (sum > max) max = sum; } return max; // verlängert wird nur einmal, sonst steht einer in einer Runde, zu der immer wieder jemand stößt, zwei Minuten auf demselben Fleck
}
// Einer allein ist keine Runde: der nächste, der gerade für sich ist, kommt mit
function hole(w, u, p, id, q, O, B, L) {
  let best = null, bd = 18; const einmal = TUN[id].einmal; for (const c of B.frei) if (c !== u && !(id === 'schwatz' && c.sz > w.t) && !(einmal && istSatt(w, c)) && !c.inside && !c.carry && !(c.scare > w.t) && c.wait <= w.t && !frisch(w, c)) { const s = marke(c), t = s && TUN[s[6]]; if (s && (!t || s[6] === 'gefolge' || t.ruf || t.alle || (s[4] && zahl(B.ort.get(s[4]) || 0) > (s[6] === 'feuer' ? 4 : 1)))) continue; const real = hyp(c.x - q.x, c.z - q.z); if (real >= 18) continue; const d = real / (FAM_ORT.has(id) && verwandt(u, c) ? 2.8 : 1); if (d < bd) { bd = d; best = c; } }
  const F = best && suche(w, best, p, id, O, B, L, q); if (!F) return; loese(w, best, L, B); plane(w, best, p, id, F, O, B, L, true);
}
// aus dem laufenden Tun herausnehmen
function weg(B, u) { const s = marke(u); if (s && B.tun[s[6]]) B.tun[s[6]]--; if (s?.[4]) B.ort.set(s[4], (B.ort.get(s[4]) || 0) & ~(1 << s[5])); u.q = []; u.path = null; u.wait = 0; }
// Achtung, Baum! Wer da liegt oder sitzt, wohin der Baum t gleich fällt (Richtung yaw), steht auf und sucht sich etwas anderes
export function raeumFallweg(w, pl, t, yaw) {
  for (const u of w.units) {
    if (!ohneArbeit(u, pl) || u.inside || u.carry || u.pauseT > w.t || u.scare > w.t || !marke(u)) continue; const o = u.q.findLast(o => o[0] === 'in' || o[0] === 'go'), [x, z] = u.q[0]?.[0] === 'do' ? [u.x, u.z] : o ? [o[1], o[2]] : [u.x, u.z]; // wer noch auf dem Weg dorthin ist, sucht sich auch etwas anderes
    if (imFallweg(t, yaw, x, z, 0.15)) { weg(leute(w, w.pl[pl]), u); setAnim(w, u, 'idle'); }
  }
}
// Er fällt: Wer gerade daruntergehen will, bleibt n Takte stehen und schaut zu. Wessen Weg dort durchführt, der sucht sich einen neuen außen herum
export function haltAn(w, t, yaw, n) {
  for (const u of w.units) {
    if (u.u !== 'civ' || u.hp <= 0 || u.inside || u.up || u.inb || !u.path || u.q[0]?.[0] !== 'go' || Math.abs(u.x - t.x) + Math.abs(u.z - t.z) > 45 || imFallweg(t, yaw, u.x, u.z)) continue;
    const l = kreuzt(w, u, t, yaw, 24); if (l === null) continue; const nah = !u.q[0][3] && !(u.scare > w.t) && u.pause !== 'feuer' && kreuzt(w, u, t, yaw, 5) !== null; u.path = null;
    if (nah) { u.wait = w.t + n; u.yaw = Math.atan2(t.x - u.x, t.z - u.z); setAnim(w, u, 'idle'); }
  }
}
export function endSiteVisits(w, b) {
  const p = w.pl[b.pl];
  if (!p || b.att || b.born <= 0 || b.w * b.d <= 3) return;
  for (const u of w.units) {
    if (!ohneArbeit(u, b.pl) || u.inside || u.carry || u.pauseT > w.t || u.scare > w.t) continue;
    if (!u.q.some(s => s[6] === 'baustelle' && s[4] === siteKey(b))) continue; // auch wer sich anderswo gerade noch verabschiedet
    weg(leute(w, p), u);
    setAnim(w, u, 'idle');
  }
}
// Fortsetzungen: etwas heimtragen. Ware ist das keine, die Lager bleiben, wie sie sind
const STAND = ['robe', 'fish', 'apple', 'bread', 'fish', 'cabbage']; // was an welchem Stand liegt, in der Reihenfolge der Plätze am Markt
const DANN = {
  eimer: (w, u, p, id, O) => trage(w, u, p, id, O, 'bucket'), korb: (w, u, p, id, O) => trage(w, u, p, id, O, KORB.find(g => p.goods[g] > 4 && w.rng.chance(0.5)) || KORB.find(g => p.goods[g] > 4) || 'bread', 1),
  markt: (w, u, p, id, O, i) => { if (w.rng.chance(0.55)) trage(w, u, p, id, O, STAND[i] || 'bread', 1); },
};
// Das eigene Haus, ohne Bett das nächste, ohne Häuser die Hauptburg
function zuhause(w, u, O) { const h = u.heim && w.bld(u.heim), gut = b => b && b.prog >= 1 && !(b.burn > 0); if (gut(h) && h.pl === u.pl) return h; let best = null, bd = 1e9; for (const i of O.H) { const b = w.bld(i); if (!gut(b)) continue; const d = hyp(b.cx - u.x, b.cz - u.z); if (d < bd) { bd = d; best = b; } } return best || w.bld(w.pl[u.pl].keep); }
// Durch die Tür hinein, n Takte unsichtbar, wieder heraus. drinnen: Schritte hinter der Tür. drin mit [3] = 1: jederzeit zur Arbeit zu rufen
function hinein(w, b, id, n, ...drinnen) { const E = eingang(w, b), tritt = ([x, z, y = null]) => ['in', x, z, null, y, b.id]; return [geh(...w.door(b)), ...E.map(tritt), ...drinnen, ['drin', n, -1, 1, 0, 0, id], tritt(E[0])]; }
function trage(w, u, p, id, O, was, greift) { const b = zuhause(w, u, O), S = u.q.findLast(s => s[0] === 'do'), a = S ? S[3] : null; u.q.push(...(greift ? [['do', 'heb', 3, a, 0, 0, id], ['load', was, 1], ['do', 'heb', 2, a, 0, 0, id]] : [['load', was, 1]]), ...hinein(w, b, id, 20 + w.rng.int(30), ['drop'])); }
// Wer Wasser holt, nimmt zu Hause den Eimer. Liegt das Haus weiter weg als der Brunnen, leiht er sich dort einen
function eimer(w, u, O, Q, q) { const b = zuhause(w, u, O); if (!b || hyp(b.cx - q.x, b.cz - q.z) > EIMER) return; Q.splice(0, 0, ...hinein(w, b, 'wasser', 12 + u.id % 8).toSpliced(-1, 0, ['load', 'eimer', 1])); }
const EIMER = VIERTEL.haus + 4; // so weit steht das Haus höchstens vom Brunnen
const SITZBANK = new Set(['bank', 'schank', 'parkett']), IMSITZEN = new Map(), imSitzen = t => { let L = IMSITZEN.get(t); if (!L) IMSITZEN.set(t, L = t.tun.map(e => (e[0] === 'idle' ? ['sit', ...e.slice(1)] : e))); return L; };
const RUHE = [['idle', 60, 90, 1]], tw = w => lichttag(w) * 8;
// Gegessen wird einmal am Tag. Derselbe Merker wie bei der Arbeit (u.tw in gewerk.js)
const satt = (w, u) => { u.tw = (Math.floor((u.tw || 0) / 8) * 8 === tw(w) ? u.tw : tw(w)) | 2; }, istSatt = (w, u) => Math.floor((u.tw || 0) / 8) * 8 === tw(w) && !!(u.tw & 2);
// Morgens vor die Tür: einen Schritt zur Seite, recken, nach dem Wetter sehen
// Aus einem Haus kommt einer nach dem anderen (MORGENS.abstand), abwechselnd nach links und rechts: Bis der Platz wieder drankommt, ist der Vorige fertig
function aufstehen(w, u, b, Q, i0) { if (b.t !== 'house') return; const [x, z] = w.toWorld(b, ...MORGENS.p[i0 % 2]), i = w.idx(x, z), a = b.rot * HP2; if (w.nav.solid[i] || w.occ[i] || w.wk[i]) return; Q.push(['in', x, z, a, null, 0], ['do', 'strecken', 24, a, 0, 0, 'aufstehen'], ['do', 'idle', 14 + u.id * 7 % 17, a + (u.id % 3 - 1) * 0.5, 0, 0, 'aufstehen']); }

// Steht dort doch noch einer, bleibt der Nächste so lange im Haus
const vorDieTuer = u => { const i = u.q.findIndex(s => s[6] === 'aufstehen'); return i > 0 && u.q[i - 1][0] === 'in' ? u.q[i - 1] : null; };
function tuerFrei(w, u) {
  const o = u.q?.[0]; if (!o || o[0] !== 'hide' || o[2] > w.t + 1 || u.job) return; const z = vorDieTuer(u); if (z && w.near(z[1], z[2], 3).some(c => { if (c === u || c.u !== 'civ' || c.inside) return false; const s = c.q?.[0], v = s?.[6] === 'aufstehen' ? [0, c.x, c.z] : c.q && vorDieTuer(c); return v ? hyp(v[1] - z[1], v[2] - z[2]) < 0.6 : !c.path && hyp(c.x - z[1], c.z - z[2]) < 0.5; })) o[2] = w.t + 7;
}

// ---------- Richtfest ----------
// Ein größerer Bau ist fertig (b.ft, gesetzt in world.js): Die Bauleute und ein paar Nachbarn stehen im Halbkreis davor, einer spricht, alle trinken und jubeln. Türweg bleibt frei
const FERTIG = { gross: 9, ruhe: 720, sammeln: 130, weit: 15, leute: 8 };
function richtplatz(w, b) { const [dx, dz] = w.door(b), a = Math.atan2(dx - b.cx, dz - b.cz), P = [-0.75, 0.75, -1.15, 1.15, -0.45, 0.45, -1.5, 1.5].map((v, i) => { const R = i === 4 || i === 5 ? 2.5 : 1.7, x = dx + Math.sin(a + v) * R, z = dz + Math.cos(a + v) * R; return w.inside(x, z, 2) ? [x, z, Math.atan2(b.cx - x, b.cz - z), null] : null; }), q = P.find(Boolean); return q ? { art: 'richtfest', key: b.id * 16 + 14, b: b.id, o: { max: FERTIG.leute }, P, x: q[0], z: q[1] } : null; }
function feier(w, b, Q, a, key, i, x, z, u, spricht) { const an = w.t + 6 * hyp(x - u.x, z - u.z), los = Math.max(an + 10, b.ft + FERTIG.sammeln), D = (was, n) => Q.push(['do', was, Math.max(6, Math.round(n)), a, key, i, 'richtfest']); D('idle', los - an); D(spricht ? 'talk' : 'idle', 34); D('drink', 24 + u.id % 7); D('cheer', 20 + u.id * 3 % 9); D('idle', 12 + u.id * 5 % 20); }

// ---------- Die Herrschaft kommt vorbei ----------
// Wer frei ist und nah steht, dreht sich um und verneigt sich. Bei schlechter Stimmung schaut man nur, bei sehr schlechter dreht man ihr den Rücken zu. u.vn = wann zuletzt
const platzArt = (w, u, o) => { const b = o[4] > 0 && w.bld(o[4] >> 4), P = b && (PLATZ[w.pl[b.pl]?.bauweise + ':' + b.t] || PLATZ[b.t]); return P ? P[o[4] & 15]?.[0] : ''; };
const HERR = { nah: 4.0, wieder: 480, zugleich: 6 }, KNIET = new Set(['pray', 'sleep', 'ill', 'sew', 'dance', 'verneigen', 'strecken', 'sitzbrot', 'sitzkrug', 'sitzred', 'sitzhorch', 'sitzwarm', 'sitzklatsch', 'drink', 'lute', 'fish', 'sweep', 'pour', 'griff']); // Hände oder Mund voll
function herrschaft(w, p) {
  const l = p.lordId && w.unit(p.lordId); if (!l || l.hp <= 0 || l.up || l.under || l.inside || (!l.path && !(l.wi > 0)) || p.musse.l & (LAGE.gefahr | LAGE.regen | LAGE.fest | LAGE.turnier)) return; let n = 0;
  for (const u of w.near(l.x, l.z, HERR.nah + 1)) if (u.q?.[0]?.[6] === 'verneigen' || u.q?.[0]?.[6] === 'abwenden') n++;
  for (const u of w.near(l.x, l.z, HERR.nah)) {
    if (n >= HERR.zugleich) return; const o = u.q?.[0];
    if (u.u !== 'civ' || u.pl !== p.id || u.inside || u.carry || u.inb || u.kind === 'oxcart' || u.siteJob || u.pause || u.pauseT > w.t || u.scare > w.t || u.wait > w.t || !o || (u.vn && w.t - u.vn < HERR.wieder)) continue;
    const vorhaben = marke(u)?.[6];
    if (vorhaben === 'gefolge' || HARRT.has(vorhaben)) continue;
    const gehend = !!u.path && o[0] === 'go' && !u.sick && !u.crim && !u.leave;
    if (gehend) {
      u.vn = w.t; n++; u.path = null;
      const a = Math.atan2(l.x - u.x, l.z - u.z);
      const gruss = p.pop < MASS.zorn ? [['do', 'frieren', 32, a + Math.PI, 0, 0, 'abwenden']]
        : p.pop < MASS.unmut ? [['do', 'idle', 24, a, 0, 0, 'abwenden']]
          : p.pop >= 72 ? [['do', 'verneigen', 15, a, 0, 0, 'verneigen'], ['do', 'cheer', 12, a, 0, 0, 'verneigen']]
            : [['do', 'verneigen', 15, a, 0, 0, 'verneigen'], ['do', 'idle', 8 + u.id % 6, a, 0, 0, 'verneigen']];
      u.q.unshift(...gruss);
      continue;
    }
    if (!ohneArbeit(u, p.id) || o[0] !== 'do' || o[6] === undefined || KNIET.has(o[1]) || frisch(w, u)) continue;
    if (RUHT.has(o[1]) && u.q.reduce((n, s) => n + (s[0] === 'do' ? s[2] : 0), 0) < SITZT.ruhe) continue; /* bliebe danach kaum noch sitzen */ const art = platzArt(w, u, o); if (art === 'schank' || art === 'parkett') continue; /* zwischen Tisch und Bank steht niemand auf */ u.vn = w.t; n++; const a = Math.atan2(l.x - u.x, l.z - u.z), m = p.pop < MASS.zorn ? ['frieren', 40, a + Math.PI, 'abwenden'] : p.pop < MASS.unmut ? ['idle', 40, a, 'abwenden'] : ['verneigen', 16, a, 'verneigen']; const vor = art === 'bank' ? w.toWorld(w.bld(o[4] >> 4), BANK.x + (o[5] ? BANK.sitz : -BANK.sitz), BANK.z + 0.38) : null;
    u.q.unshift(...(vor ? [['in', vor[0], vor[1], a, null, 0]] : []), ['do', m[0], m[1], m[2], 0, 0, m[3]], ...(m[0] === 'verneigen' ? [['do', p.pop >= 72 ? 'cheer' : 'idle', 10 + u.id % 7, a, 0, 0, 'verneigen']] : []), ...(vor ? [['in', u.x, u.z, o[3], null, 0]] : [])); // von der Bank tritt man erst einen Schritt vor und setzt sich danach wieder
  }
}

// ---------- Regie: auf eine neue Lage reagiert der ganze Hof, nicht nur, wer zufällig gerade fertig ist ----------
function umschwung(w, p, B, alt, neu) {
  const G = gewichte(neu), kam = neu & ~alt, eilig = kam & (LAGE.regen | LAGE.gefahr);
  for (const u of B.frei) {
    const s = marke(u), id = s?.[6];
    if (id === 'gefolge') { if (neu & OHNE_GEFOLGE) weg(B, u); continue; }
    if (!s && u.q[0]?.[0] === 'do' && !u.carry && !(u.scare > w.t)) u.q[0][2] = Math.min(u.q[0][2], 3 + w.rng.int(24)); if (!s || !TUN[id] || G[id] > 0) continue; if (u.inside) { if (s[0] === 'hide' && HAUS.has(id) && !(neu & LAGE.gefahr) && !(s[2] < w.t + 260 && u.q.some(o => o[6] === 'aufstehen'))) /* wer gleich aufsteht, wartet, bis vor der Tür Platz ist */ s[2] = Math.min(s[2], w.t + w.rng.int(140)); continue; } if (u.scare > w.t || u.carry) continue;
    if (u.q[0] === s && s[0] === 'do') { const n = 3 + w.rng.int(eilig ? 24 : 150); s[2] = Math.min(s[2], eilig || !RUHT.has(s[1]) ? n : Math.max(n, SITZT.ruhe - seit(w, u, s))); let j = u.q.length - 1; while (j > 0 && u.q[j][6] === undefined) j--; u.q = [s, ...u.q.slice(j + 1).filter(o => o[0] === 'in')]; } // zu Ende bringen, Rückweg behalten
    else if (kam & LAGE.gefahr || (id === 'unterstand' && (alt & ~neu & LAGE.regen)) || eilig && u.id % teile(B) === 0) { u.q = []; u.path = null; } // bei Regen die übrigen in den nächsten Takten (schauer), nach Regenende laufende Wege zum Vordach sofort freigeben
  }
}
// Wer in einer Traube steht, bleibt meist, solange es den Grund dafür gibt. Sonst käme und ginge die ganze Versammlung alle halbe Minute
const HARRT = new Set(['hungern', 'murren', 'festmahl', 'turnier']);
function ausharren(w, B, L) {
  const G = gewichte(L); for (const u of B.frei) { const s = u.q[0], id = s?.[6]; if (s?.[4] === TABLE || !HARRT.has(id) || !(G[id] > 1)) continue; let n = 0; for (const o of u.q) if (o[0] === 'do') n += o[2]; if (n < MASS.takt + 10 && w.rng.chance(0.72)) tue(w.rng, u.q, TUN[id].tun, w.rng.int(90, 190), s[3], s[4], s[5], id); }
}
const wegzu = (w, p, Z, r) => { const f = fuss(w, kachel(w, Z), p.id, r); return u => (hyp(Z.x - u.x, Z.z - u.z) > r ? 99 : f(w.idx(u.x, u.z))); };
// Was noch kommt, bevor einer dem Ruf folgt: Aus einer Runde winkt er erst zum Abschied, bei Regen zögert der eine kürzer, der andere länger, und vom Vordach oder Wirtshaustisch geht es denselben Weg heraus wie hinein
function abschied(w, u, L, B) {
  const o = u.q[0]; if (L & LAGE.gefahr || o?.[0] !== 'do' || !o[4] || o[6] === undefined) return []; let j = u.q.length - 1; while (j > 0 && u.q[j][6] === undefined) j--; const n = L & LAGE.regen ? 2 + Math.floor(hash2(u.id, w.t, 8) * REGEN.los[o[6] === 'unterstand' ? 1 : 0]) : TUN[o[6]]?.runde === 1 && kreis(w, u, o[4]).length > 1 ? RUNDE.gruss : 0, R = u.inb ? u.q.slice(j + 1).filter(s => s[0] === 'in') : [];
  if (n) B.ort.set(o[4], (B.ort.get(o[4]) || 0) | 1 << o[5]); return n ? [['do', L & LAGE.regen ? o[1] : 'idle', n, o[3], o[4], o[5], o[6]], ...R] : R; // so lange ist der Platz noch seiner
}
function loese(w, u, L, B) { const q = u.q; weg(B, u); u.q = q; u.q = abschied(w, u, L, B); }
function rufe(w, p, O, B, L, id, n, nur, r = 99, ab = 0, darf = null) { // nur Leute, die höchstens r Kacheln Weg haben, und mindestens ab. darf: und für die das hier stimmt
  const einmal = TUN[id].einmal, eilt = L & (LAGE.regen | LAGE.gefahr), haus = u => { const h = (id === 'heim' || id === 'essen') && u.heim && w.bld(u.heim); return h ? hyp(h.cx - u.x, h.cz - u.z) : 98; };
  const Z = nur || (id !== 'heim' && TUN[id].wo.length === 1 && O.A[TUN[id].wo[0]]?.[0]), W = Z && r < 99 ? wegzu(w, p, Z, r) : null, C = B.frei.filter(u => { const s = marke(u); return !u.inside && !u.carry && s?.[6] !== 'gefolge' && !(einmal && istSatt(w, u)) && !(u.scare > w.t) && (eilt || !frisch(w, u)) && !(id === 'heim' && haus(u) > r) && !(s && (TUN[s[6]]?.ruf && !(TROCKEN.has(id) && s[6] === 'unterstand' && (id !== 'essen' || haus(u) <= REGEN.nah)) || id === 'unterstand' && TROCKEN.has(s[6]) || s[6] === id || (id === 'heim' && (s[6] === 'feuer' || ((s[6] === 'schank' || s[6] === 'schankstube' || s[6] === 'feierabend') && zwischen(w, 17, ZECHE.heim)))))) && (!W || W(u) < r && !(W(u) < ab)) && (!darf || darf(u)); }); if (Z) { const fern = u => (W ? W(u) : hyp(Z.x - u.x, Z.z - u.z)) - (id === 'kirche' || id === 'messe' ? 14 * Math.min(1, u.bl ? (w.t - u.bl) / BAL.BLESS_TICKS : 1) : 0); C.sort((a, b) => fern(a) - fern(b) || a.id - b.id); } else if (id === 'heim' && L & LAGE.regen) C.sort((a, b) => haus(a) - haus(b) || a.id - b.id); // wer am nächsten steht; zur Kapelle zieht es außerdem den, der lange keinen Segen hatte, und läutet es bei Regen, auch die unterm Vordach
  let da = 0, umsonst = 0; for (const u of C) { if (da >= n) break; const F = suche(w, u, p, id, O, B, L, nur); if (!F) { if (++umsonst > (nur || Z ? 3 : 8)) break; continue; } loese(w, u, L, B); plane(w, u, p, id, F, O, B, L, true); da++; } return da; // kommt einer nicht hin, folgt der Nächste dem Ruf. Nach vier Absagen ist dort wohl kein Platz
}
// Was viele auf einmal betrifft, verteilt sich auf mehrere Takte: Sechzig Leute, die im selben Takt einen Platz suchen, wären ein Ruckler im Bild, und zugleich loslaufen sollen sie auch nicht
const SCHUB = 12, teile = B => (B.frei.length > 30 ? SCHUB : 1); // in einem kleinen Hof reagieren alle sofort
// Es regnet: Wer in der Nähe wohnt, läuft heim, der Rest stellt sich unter. Abends und nachts gehen alle heim. Wer drinnen ist, bleibt es, solange es gießt. k: der wievielte Takt seit dem Ruf (p.musse.nr)
function schauer(w, p, O, B, L, k) {
  const n = B.frei.length, G = gewichte(L), T = teile(B); if (!n || k >= T) return;
  if (k) for (const u of B.frei) if (u.id % T === k && !u.inside && !u.carry && u.path && !(u.scare > w.t)) { const id = marke(u)?.[6]; if (TUN[id] && !(G[id] > 0)) weg(B, u); } // wer unterwegs war, überlegt es sich
  if (k < 6) { const viel = T > 1 ? REGEN.schub : n, spaet = L & LAGE.nacht || zwischen(w, REGEN.abend, 4.4), soll = Math.ceil(n * (spaet ? REGEN.alle : REGEN.anteil)) - ['heim', 'essen', 'schankstube', 'messe'].reduce((s, id) => s + (B.tun[id] || 0), 0); if (soll > 0) rufe(w, p, O, B, L, 'heim', Math.min(soll, viel), null, spaet ? 99 : REGEN.nah); }
  if ((k >= 4 || T < 2) && !(L & LAGE.nacht)) { const R = TUN.unterstand.ruf, soll = Math.min(Math.max(Math.ceil(n * R[0]), R[1]), R[2], n) - (B.tun.unterstand || 0); if (soll > 0) rufe(w, p, O, B, L, 'unterstand', T > 1 ? Math.min(soll, REGEN.schub >> 1) : soll); }
  if (!k) for (const u of B.frei) { const s = u.q[0]; if (u.inside && s?.[0] === 'hide' && (s[6] === 'heim' || s[6] === 'essen') && s[2] < w.t + REGEN.trocken) s[2] = w.t + REGEN.trocken + Math.floor(hash2(u.id, w.t, 9) * REGEN.streut); }
}
// Zu Tisch: Nach und nach setzt sich das halbe Dorf und isst, die einen auf Bank, Holzstapel und Anger, die anderen daheim. Bei Regen und Schnee isst niemand draußen
function tisch(w, p, O, B, L) {
  const n = B.frei.length; if (!n || L & (LAGE.gefahr | LAGE.hunger) || !zwischen(w, ...TISCH.um)) return; const [von, bis] = TISCH.um.map(beiStunde), reif = Math.min(1, (himmel(w).ph - von + MASS.takt) / (bis - von)), soll = Math.ceil(n * TISCH.anteil * reif) - B.frei.filter(u => istSatt(w, u)).length; if (soll <= 0) return;
  const da = gewichte(L).mittag > 0 ? rufe(w, p, O, B, L, 'mittag', Math.min(TISCH.zugleich, Math.ceil(soll * TISCH.draussen))) : 0; if (soll > da) rufe(w, p, O, B, L, 'essen', Math.min(TISCH.zugleich, soll - da));
}
function regie(w, p, O, B, L, M) {
  const G = gewichte(L), n = B.frei.length; if (!n) return; for (const u of B.frei) if (u.inside && u.q[0]?.[0] === 'hide' && w.bld(u.inside)?.burn > 0) u.q[0][2] = w.t; // brennt es, kommen alle heraus
  if (L & LAGE.regen && !(L & LAGE.gefahr)) { M.nr = w.t; schauer(w, p, O, B, L, 0); }
  for (const id of ['hungern', 'murren', 'festmahl', 'turnier', 'tanz', 'laute']) { const R = TUN[id].ruf; if (!(G[id] > 1)) continue; const soll = Math.min(Math.max(Math.ceil(n * R[0]), R[1]), R[2], n) - (B.tun[id] || 0); if (soll > 0) rufe(w, p, O, B, L, id, soll); }
  if (zwischen(w, ZECHE.frueh, ZECHE.bis) && !(L & (LAGE.gefahr | LAGE.hunger))) { // Feierabend: Die Bänke vor jedem Wirtshaus füllen sich mit denen, die es am nächsten haben, bis die Zeche gemacht ist. Bei Regen und Schnee sitzt man drinnen. Ist das Fass leer, sitzen trotzdem ein paar draußen
    const wo = L & LAGE.regen || himmel(w).schnee ? 'schankstube' : 'schank', K = w.blds.filter(b => b.t === 'inn' && b.pl === p.id && b.prog >= 1 && b.on && (BRAUCHT.bier(w, p, b) || wo === 'schank' && b.ws.length)), ab = zwischen(w, ZECHE.von, ZECHE.bis) ? 0 : ZECHE.fern, weit = Math.min(ZECHE.weit, Math.floor(nochBier(w) / 60) * 10), wege = K.map(b => fuss(w, w.idx(...w.door(b)), p.id, ZECHE.weit));
    K.forEach((b, i) => { const darf = u => { const rest = bisBett(w, u), h = rest < EWIG && bett(w, u, O); if (!h) return true; const v = wege[i](w.idx(...w.door(h))); return v <= ZECHE.wohnt && (wege[i](woIst(w, u)) + v) * HEIM.je + ZECHE.sitzt + 30 < rest; }, Z = (O.A[wo] || NIX).filter(q => q.b === b.id), da = Z.reduce((s, q) => s + zahl(B.ort.get(q.key) || 0), 0), voll = BRAUCHT.bier(w, p, b), nahe = B.frei.filter(u => { const j = woIst(w, u), d = wege[i](j); return d < weit && darf(u) && wege.every((f, k) => k === i || f(j) > d || f(j) === d && k > i); }).length, soll = Math.min(voll ? ZECHE.gaeste : ZECHE.trocken, Math.ceil(nahe * ZECHE.anteil)) - da; let neu = Math.min(soll, 3); for (const q of Z) if (neu > 0) neu -= rufe(w, p, O, B, L, voll ? wo : 'feierabend', neu, q, weit, ab, darf); }); }
  tisch(w, p, O, B, L);
  if (L & LAGE.nacht && !(L & (LAGE.gefahr | LAGE.regen))) { const da = B.tun.feuer || 0; if (da < 5) rufe(w, p, O, B, L, 'feuer', Math.min(5 - da, 1 + (n >> 3))); } // ein paar bleiben bis zum Morgen am Feuer
  if (L & LAGE.nacht && !(L & LAGE.gefahr)) { const spaet = zwischen(w, 20.8, 4.4), soll = Math.ceil(n * (spaet ? 0.85 : 0.55)) - (B.tun.heim || 0) - (B.tun.schankstube || 0); if (soll > 0) rufe(w, p, O, B, L, 'heim', Math.min(soll, 1 + Math.ceil(n / (spaet ? 2 : 5)))); } // nach und nach gehen die Lichter an und die Leute heim, zu später Stunde alle bis auf die am Feuer
  const G0 = L & LAGE.kirche && !(L & (LAGE.gefahr | LAGE.nacht)) && laeuten(w); if (G0 && M.k !== G0[0]) { // Frühmesse, Mittagsläuten, Vesper: Ein Teil kniet vor der Tür, die übrigen sitzen drinnen, bei Regen alle. Beim allerersten Läuten bleibt drinnen leer: Beim Start soll man seine Leute sehen
    const [, anteil, hi, voll, weit] = G0[1], schon = (B.tun.kirche || 0) + (B.tun.messe || 0), vorher = G0[0] === M.kv; M.kv = G0[0]; let fehlt = 0; const gut = b => b.pl === p.id && b.prog >= 1 && GLAUBE.includes(b.t), K = w.blds.filter(b => gut(b) && (O.A.andacht || NIX).some(q => q.b === b.id));
    for (const k of K) { const platz = art => (O.A[art] || NIX).find(q => q.b === k.id), Z = platz('andacht'), X = platz('gestuehl'), soll = Math.min(Math.max(Math.ceil(n * anteil / K.length), 3), TUN.messe.ruf[2]) - (vorher ? Math.ceil(schon / K.length) : 0); if (soll <= 0) continue; let hier = Z && !(L & LAGE.regen) ? rufe(w, p, O, B, L, 'kirche', Math.min(soll, hi), Z, weit) : 0; if (X && voll && hier < soll && w.t > BAL.WEEK) hier += rufe(w, p, O, B, L, 'messe', soll - hier, X, weit); fehlt += soll - hier; if (hier && !(vorher && schon)) w.sfx(GLOCKE[k.t] || 'bell_small', k.cx, k.cz, 0.3); } if (vorher || fehlt < 2) M.k = G0[0]; } // wer sich beim ersten Läuten eben erst gesetzt hatte, kommt beim zweiten
  if (!(L & (LAGE.regen | LAGE.gefahr | LAGE.nacht)) && !(w.t - (M.rf ?? -9999) < FERTIG.ruhe)) for (const b of w.blds) if (b.ft && b.pl === p.id && w.t - b.ft < 90 && !b.gone) { const Z = richtplatz(w, b); if (Z && rufe(w, p, O, B, L, 'richtfest', FERTIG.leute, Z, FERTIG.weit) > 2) { M.rf = w.t; break; } }
  if (!(L & (LAGE.regen | LAGE.gefahr))) for (const b of w.blds) if (b.pl === p.id && !b.att && !b.gone && b.born > 0 && w.t - b.born < 100 && b.w * b.d > 3) { const Z = neubau(w, b); if (!Z) continue; const da = zahl(B.ort.get(Z.key) || 0); if (da < 3) rufe(w, p, O, B, L, 'baustelle', 3 - da, Z, 15); }
  if (B.tun.laute) for (const u of B.frei) if (u.anim === 'lute' && w.rng.chance(0.6)) w.sfx('lute_riff', u.x, u.z, 0.4);
}

// ---------- Aufruf ----------
// Einmal je Takt, vor allen anderen (tickPeople). Regen und sein Ende sieht jeder sofort, die übrige Lage wird alle MASS.takt Ticks geprüft, bei jeder Burg zu ihrer Zeit
export function umsicht(w) {
  if (w.opt.musse === false) return; if (w.t % 5 === 1) for (const p of w.pl) if (p.alive && p.musse) herrschaft(w, p); for (const u of w.units) if (u.u === 'civ') if (u.inside) tuerFrei(w, u); else if ((w.t + u.id) % 4 === 0 && u.path) begegnen(w, u); heimwaerts(w); const x = w.flags.wx || {}, nass = (x.k === 'rain' || x.k === 'storm') && x.a > MASS.regen;
  for (const p of w.pl) {
    if (!p.alive || !p.keep) continue; const M = p.musse ||= { t: 0, l: 0, k: -1, f: 0, nr: -99 }; const k = w.bld(p.keep); if (!k) continue;
    if (w.t < M.t && nass === !!(M.l & LAGE.regen)) { // zwischen zwei Prüfungen nur, was auf mehrere Takte verteilt ist
      if (nass && w.t - M.nr < SCHUB && !(M.l & LAGE.gefahr)) schauer(w, p, orte(w, p, k), leute(w, p), M.l, w.t - M.nr); else if ((w.t + p.id * 5) % SCHUB === 0 && zwischen(w, ...TISCH.um)) tisch(w, p, orte(w, p, k), leute(w, p), M.l); continue;
    }
    const O = orte(w, p, k), B = leute(w, p), alt = M.l, ab = p.id * 7 % MASS.takt; M.t = (Math.floor((w.t - ab) / MASS.takt) + 1) * MASS.takt + ab; M.l = bestimme(w, p, k); M.f = danger(w, { pl: p.id }, ...w.door(k), MASS.weit + MASS.sicher) || O.Q.some(q => hyp(q.x - k.cx, q.z - k.cz) > MASS.weit - VIERTEL.haus && danger(w, { pl: p.id }, q.x, q.z, VIERTEL.haus + MASS.sicher + 4)) ? 1 : 0;
    if ((alt ^ M.l) & ~(LAGE.kirche | LAGE.sucht | LAGE.morgen | LAGE.mittag | LAGE.abend)) umschwung(w, p, B, alt, M.l); ausharren(w, B, M.l); regie(w, p, O, B, M.l, M);
  }
}
const GW = new Float64Array(IDS.length); // Gewichte der laufenden Wahl
// true: u.q ist gefüllt. false: hier gibt es nichts zu tun, dann gilt das alte Verhalten am Feuer (mit w.opt.musse = false immer, zum Vergleichen)
export function musse(w, u, p) {
  const k = w.bld(p.keep), M = p.musse; if (!k || !M || w.opt.musse === false) return false; const O = orte(w, p, k), B = leute(w, p), L = M.l, V = gewichte(L);
  if (!(L & LAGE.gefahr) && mussHeim(w, u, O)) { // es ist spät genug. Nur wer nachts am Burgfeuer sitzt und es weit hätte, bleibt dort
    const Z = O.A.feuer?.[0], b = bett(w, u, O), amFeuer = Z && bisBett(w, u) <= 0 && hyp(Z.x - u.x, Z.z - u.z) < 5 && !schafft(w, b, p.id, woIst(w, u), HEIM.feuer * HEIM.je), F = amFeuer && suche(w, u, p, 'feuer', O, B, L) || suche(w, u, p, 'heim', O, B, L);
    if (F) { plane(w, u, p, F[0].art === 'feuer' ? 'feuer' : 'heim', F, O, B, L, true); return true; }
  }
  // Erst wenn der bisherige Weg zu Ende ist, darf sich jemand dem
  // Rundgang anschließen. Die nächste Wegmarke setzt der Burgherr.
  const l = p.lordId && w.unit(p.lordId);
  if (!(L & OHNE_GEFOLGE) && (B.tun.gefolge || 0) < 2 && l?.wi === 1 && l.path && !l.up && !l.o && !l.tg && l.hp > 0 && darfMitgehen(w, u, p.id) && hyp(l.x - u.x, l.z - u.z) <= 9) {
    u.q.push(['do', 'idle', TUN.gefolge.dauer[0], Math.atan2(l.x - u.x, l.z - u.z), 0, 0, 'gefolge']);
    B.tun.gefolge = (B.tun.gefolge || 0) + 1;
    return true;
  }
  const voll = istSatt(w, u), alt = u.da >= 0 && alter(w, u) >= GREIS, h = L & LAGE.regen && !(L & LAGE.nacht) ? w.bld(u.heim) : null, fern = !!h && hyp(h.cx - u.x, h.cz - u.z) > REGEN.nah; let sum = 0; for (let i = 0; i < IDS.length; i++) { const id = IDS[i]; sum += GW[i] = voll && TUN[id].einmal || u.sz > w.t && id === 'schwatz' ? 0 : V[id] * (alt && id === 'bank' ? 45 : id === 'heim' && fern ? 0.2 : 1); }
  for (let v = 0; v < 26 && sum > 1e-6; v++) {
    let r = w.rng.next() * sum, k = -1; for (let i = 0; i < IDS.length; i++) if (GW[i] > 0) { k = i; if ((r -= GW[i]) <= 0) break; } if (k < 0) break; const id = IDS[k], t = TUN[id]; if (v < 14 && w.rng.next() > naehe(w, u, t, O)) continue; // zu weit für den Augenblick: noch einmal überlegen
    const F = t.alle && (B.tun[id] || 0) >= Math.max(1, Math.ceil(t.alle * B.frei.length)) ? null : suche(w, u, p, id, O, B, L); if (F) { plane(w, u, p, id, F, O, B, L); return true; } sum -= GW[k]; GW[k] = 0;
  }
  if (bisBett(w, u) < EWIG && !(L & LAGE.gefahr)) { const F = suche(w, u, p, 'heim', O, B, L); if (F) { plane(w, u, p, 'heim', F, O, B, L, true); return true; } } // abends findet sich in der Nähe nichts mehr: heim
  // No safe spot. Reconsider at the next check instead of walking back to the fire.
  if (L & LAGE.gefahr) {
    u.q.push(['do', 'idle', M.t - w.t]);
    return true;
  }
  return false;
}
