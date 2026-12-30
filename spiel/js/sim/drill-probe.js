// Schaukaempfe ohne Bild: dieselbe Simulation wie in der Partie auf einer eigenen kleinen Karte. Rein, in Node testbar, gleicher Startwert = gleicher Verlauf.
// Eine Seite ist { t: Truppe, s: Schule 0..2, gr: Rang 0..3, n: Zahl }, dazu wahlweise mit: [weitere Seiten], die mitkaempfen (Banner, Feldscher).
//   probe(a, b, o)   ein Kampf, sofort            Reihe   viele Kaempfe in kleinen Haeppchen, Seiten im Wechsel, Startwerte fest
//   warum(a, b, o)   Gruende aus den Werten       preis, gleichstand   was ein Mann kostet und wie viele man fuer dasselbe Geld bekommt
import { World } from './world.js';
import { UNITS, MULT } from '../data/units.js';
import { GOODS } from '../data/goods.js';
import { COVER } from '../data/balance.js';
import { GRADES, FEE, DRILL, PARRIED, school, trained, traits } from '../data/drill.js';
import { reachOf } from './army.js';

const N = 48, M = N / 2, WAND = 24, KASSE = 1200, FREI = { free: true, done: true }, WEIT = -999; // Karte, Mitte, erste Mauerreihe, Warenwert je Seite, Burgen ausser Reichweite: niemand erholt sich nebenher
export const LEITER = 'ladder', TAKTE = { boden: 900, mauer: 1500 }, PATT = 300; // so lange (Takte) wird hoechstens gekaempft; Patt: so lange ohne einen Treffer
const seite = q => ({ t: q.t, s: q.s | 0, gr: q.gr | 0, n: q.n, mit: q.mit || null }), klettert = q => !!UNITS[q.t].climbs || !!UNITS[q.t].rng;

// ---------- Preise ----------
export const wert = t => { const d = UNITS[t]; return d.gold + (d.honour || 0) * 5 + (d.merc || d.engine ? 0 : 25) + Object.entries(d.kit || {}).reduce((a, [g, n]) => a + n * (g === 'horse' ? 60 : (GOODS[g].buy + GOODS[g].sell) / 2), 0); }; // Gold, Waffen zum Mittelpreis, 25 je Einwohner, Ehre
export const preis = a => Math.round((wert(a.t) + (a.s ? (FEE[a.t] || 0) * DRILL.rebate[Math.max(1, a.gr | 0)] : 0)) * 10) / 10; // Lehrgeld nach Rang; der Rang selbst ist nicht zu kaufen
export const leitern = n => Math.max(2, Math.min(8, Math.round(n / 3))); // so viele Leitertraeger braucht ein Sturm
// Stueckzahlen [a, b] fuer gleichen Preis, kleinster Rest bei rund kasse je Seite. Auf der Mauer zahlt a seine Leitern mit
export function gleichstand(a, b, { kasse = KASSE, ort = 'boden' } = {}) {
  const A = preis(a), B = preis(b), L = n => (ort === 'mauer' && !klettert(a) ? leitern(n) * wert(LEITER) : 0); if (A === B && ort !== 'mauer') { const n = Math.max(1, Math.round(kasse / A)); return [n, n]; } let best = null, bs = 1e9;
  for (let i = 1; i <= 60; i++) { const ga = A * i + L(i), j = Math.max(1, Math.round(ga / B)), gb = B * j; if (j > 60) continue; const s = Math.abs(ga - gb) / Math.max(ga, gb) + Math.abs(Math.log((ga + gb) / 2 / kasse)) * 0.14; if (s < bs) { bs = s; best = [i, j]; } } return best || [1, 1];
}

// ---------- ein Kampf ----------
const leer = () => { const h = new Float32Array((N + 1) * (N + 1)).fill(0.4), S = N * N, st = { x: WEIT, z: WEIT }; return { v: 1, name: 'Fechtboden', N, seed: 7, h, ter: new Uint8Array(S), dep: new Uint8Array(S), trees: [], starts: [st, st], sites: [], herds: [], packs: [], camps: [], gates: [{ x: 4, z: M }], props: [] }; };
const summe = (L, k) => { let s = 0; for (const u of L) s += u[k]; return s; }, kraft = L => { let s = 0; for (const u of L) if (u.hp > 0) s += u.hp; return s; };
export class Kampf { // laeuft in beliebig kleinen Schritten; tausch = 1: b zieht zuerst und steht auf der anderen Seite
  constructor(a, b, { seed = 1, ort = 'boden', takte = TAKTE[ort], tausch = 0 } = {}) {
    a = seite(a); b = seite(b); if (!a.n || !b.n) { const [i, j] = gleichstand(a, b, { ort }); a.n ||= i; b.n ||= j; } this.ort = ort; this.takte = takte; this.mauer = ort === 'mauer';
    const P = [0, 1].map(i => ({ name: i ? 'B' : 'A', preset: 'poor', people: 0, stock: false, nokeep: 1, color: i })), w = this.w = new World(leer(), { seed, players: P, settings: { events: false, crime: false, waste: false, rats: false, illness: false, limit: 999 } }); w.emit = () => {}; // Bild und Ton fallen weg
    const V = tausch ? [b, a] : [a, b], A = tausch ? 1 : 0; this.pa = A; if (this.mauer) this.wall(1 - A);
    const L = V.map((q, pl) => (this.mauer ? (pl === A ? this.stelle(q, pl, WAND - 12, -1) : this.oben(q, pl)) : this.stelle(q, pl, pl ? M + 12 : M - 12, pl ? 1 : -1))); this.a = L[A]; this.b = L[1 - A]; this.k = [this.a, this.b].map(L => ({ L, hp0: summe(L, 'mhp'), n0: L.length, sch: 0, vor: L.map(u => u.hp) }));
    if (this.mauer) this.sturm(a, A); else L.forEach((X, pl) => w.cmd({ t: 'order', pl, ids: X.map(u => u.id), o: 'amove', x: M, z: pl ? M - 14 : M + 14 })); this.schuss = [0, 0]; this.ruhe = 0; this.ende = 0; this.fertig = false;
  }
  mann(q, pl, x, z, o) { const u = this.w.addSoldier(q.t, pl, x, z, o); u.st = 'attack'; u.sc = q.s; u.gr = q.gr; u.xp = GRADES[q.gr].xp; u.sT = WEIT; return u; }
  stelle(q, pl, z, dz) { const c = Math.ceil(Math.sqrt(q.n * 2.2)), L = Array.from({ length: q.n }, (_, i) => this.mann(q, pl, M + (i % c - c / 2) * 0.9, z + ((i / c) | 0) * 0.9 * dz * (this.mauer ? -1 : 1))); (q.mit || []).forEach((m, j) => { for (let i = 0; i < m.n; i++) L.push(this.mann(seite(m), pl, M + (i - m.n / 2 + 0.5) * 2.4, z + (((q.n - 1) / c | 0) + 1.2 + j) * 0.9 * dz * (this.mauer ? -1 : 1))); }); return L; }
  // Ringmauer quer ueber den ganzen Platz, zwei Reihen tief: Verteidiger oben, Angreifer davor
  wall(pl) { const w = this.w; for (let x = 0; x < N; x++) for (const z of [WAND, WAND + 1]) w.setWall(pl, 'wall', x, z); w.nav.reset(); w.nav.update(); w.gridBuild(); }
  oben(q, pl) { const w = this.w, L = [], set = (e, i, r, c) => { const x = M + (i % c - (c - 1) / 2) * 0.95, z = WAND + 0.45 + r, y = w.nav.deck[w.idx(x, z)], u = this.mann(e, pl, x, z, { exact: true, up: 1, hu: 1, y }); u.oy = y; u.st = 'defend'; u.yaw = Math.PI; L.push(u); }, c = Math.min(N - 4, Math.max(3, Math.ceil(q.n / 2))); for (let i = 0; i < q.n; i++) set(q, i, (i / c | 0) & 1, c); for (const m of q.mit || []) for (let i = 0; i < m.n; i++) set(seite(m), i, 1, m.n); return L; }
  sturm(a, pl) { // der Haufen rueckt bis unter die Mauer, stellt die Leitern und steigt hinauf. Was umgestossen wird, richten die Leitertraeger genau einmal wieder auf
    const w = this.w, ids = this.a.map(u => u.id), go = (o, z, up) => w.cmd({ t: 'order', pl, ids, o, x: M, z, up }); if (UNITS[a.t].rng) return void go('amove', WAND - 7); if (klettert(a)) return void go('amove', WAND + 9); go('move', WAND - 4);
    const n = leitern(a.n), X = Array.from({ length: n }, (_, i) => Math.round(M + (i - (n - 1) / 2) * 2)), noch = X.map(() => 2), frei = X.map(() => 0); let da = 0;
    this.los = () => { if (!da) { if (w.t < 160 && this.a.some(u => u.hp > 0 && u.o)) return; da = w.t; } if (w.t % 5) return; X.forEach((x, i) => { if (noch[i] && w.t >= frei[i] && !w.ladders.some(l => l.tx === x)) { if (noch[i] === 1 && !frei[i]) { frei[i] = w.t + 40; return; } noch[i]--; w.ladders.push({ id: w.nid++, k: 'ladder', x, z: WAND - 1, tx: x, tz: WAND, up: 0.02, pl, hp: 60 }); } });
      if (da > 0 && w.ladders.some(l => l.up > 0.5)) { da = -1; go('amove', WAND + 0.5, 1); } if (!w.ladders.length && !noch.some(Boolean) && !this.a.some(u => u.hp > 0 && (u.up || u.lk))) this.ende = 1; }; // ohne Leitern ist der Sturm vorbei
  }
  schritt(n = 1) { // n Takte weiter → fertig?
    const w = this.w, K = this.k; while (n-- > 0 && !this.fertig) { w.tick(); this.los?.(); for (let i = 0; i < 2; i++) { const { L, vor } = K[i]; let s = 0; for (let j = 0; j < L.length; j++) { const u = L[j], h = u.hp > 0 ? u.hp : 0; if (h < vor[j]) s += vor[j] - h; vor[j] = h; if (u.sT === w.t && h) this.schuss[i]++; } if (s) this.ruhe = w.t; K[1 - i].sch += s; } if (w.t >= this.takte || this.ende || w.t - this.ruhe > PATT || !kraft(this.a) || !kraft(this.b)) this.fertig = true; } return this.fertig;
  }
  get lage() { // Stand zu jeder Zeit, am Ende das Ergebnis
    const [A, B] = this.k, r = [A, B].map(k => Math.round(kraft(k.L) / k.hp0 * 1000) / 10), leben = k => k.L.filter(u => u.hp > 0).length, paar = f => [f(A, 0), f(B, 1)]; const sieger = !this.fertig ? null : r[0] > 0 && r[1] <= 0 ? 'a' : r[1] > 0 && r[0] <= 0 ? 'b' : this.mauer && r[1] > 0 ? 'b' : 'x'; // Ablauf der Zeit: die Mauer hat gehalten, auf dem Boden unentschieden
    return { sieger, rest: r, uebrig: paar(leben), sek: this.w.t / 10, schaden: paar(k => Math.round(k.sch)), hiebe: paar((k, i) => summe(k.L, 'bn') - this.schuss[i]), abwehr: paar(k => summe(k.L, 'np')), schuesse: [...this.schuss] };
  }
}
export function probe(a, b, o = {}) { const k = new Kampf(a, b, o); k.schritt(k.takte); return k.lage; }

// ---------- viele Kaempfe ----------
const NOW = globalThis.performance ? () => performance.now() : () => Date.now();
export class Reihe {
  constructor(a, b, { n = 100, ort = 'boden', seed = 11, takte } = {}) { const [i, j] = gleichstand(a, b, { ort }); this.A = { ...a, n: a.n || i }; this.B = { ...b, n: b.n || j }; this.soll = n; this.ort = ort; this.seed = seed; this.takte = takte; this.i = 0; this.k = null; this.S = { n: 0, a: 0, b: 0, x: 0, rest: [0, 0], uebrig: [0, 0], sek: 0, schaden: [0, 0], hiebe: [0, 0], abwehr: [0, 0], schuesse: [0, 0] }; this.werte = []; }
  // rechnet hoechstens ms Millisekunden weiter, haelt auch mitten im Kampf an. true = alle Kaempfe sind durch
  schritt(ms = 6) { const t0 = NOW(); while (this.i < this.soll) { this.k ||= new Kampf(this.A, this.B, { seed: this.seed + (this.i >> 1) * 7, tausch: this.i & 1, ort: this.ort, takte: this.takte }); if (this.k.schritt(12)) { this.zaehle(this.k.lage); this.k = null; this.i++; } if (NOW() - t0 >= ms) break; } return this.i >= this.soll; }
  zaehle(r) { const S = this.S; S.n++; S[r.sieger]++; S.sek += r.sek; for (const k of ['rest', 'uebrig', 'schaden', 'hiebe', 'abwehr', 'schuesse']) { S[k][0] += r[k][0]; S[k][1] += r[k][1]; } this.werte.push(Math.round((r.rest[0] - r.rest[1]) * 10) / 10); }
  get stand() { const S = this.S, n = S.n || 1, m = v => Math.round(v / n * 10) / 10, r = { n: S.n, soll: this.soll, a: S.a, b: S.b, x: S.x, sek: m(S.sek), werte: this.werte.slice() }; for (const k of ['rest', 'uebrig', 'schaden', 'hiebe', 'abwehr', 'schuesse']) r[k] = S[k].map(m); return r; } // werte: je Kampf Rest-Lebenskraft a minus b
}
export function reihe(a, b, o) { const R = new Reihe(a, b, o); while (!R.schritt(1e9)); return R.stand; } // alles auf einmal, fuer Tests und Werkzeuge
// ---------- warum gewinnt einer? ----------
// Jeder Grund traegt ein Gewicht: um wie viel (als Logarithmus) verschiebt er die Staerke. Alles kommt aus units.js, drill.js und balance.js
const WAFFE = { blade: 'Klingen', blunt: 'stumpfe Waffen', thrust: 'Spieße', axe: 'Äxte', arrow: 'Pfeile', bolt: 'Bolzen', javelin: 'Wurfspeere', fire: 'Brandtöpfe' }, STOFF = { cloth: 'Stoff', leather: 'Leder', mail: 'Kettenhemd', plate: 'Platte' }, ARTEN = Object.keys(WAFFE), RUST = Object.keys(STOFF);
const mitte = L => L.reduce((s, v) => s + v, 0) / L.length, UEBLICH = Object.fromEntries(ARTEN.map(w => [w, Object.fromEntries(RUST.map(r => [r, Math.sqrt(mitte(RUST.map(q => MULT[w][q])) * mitte(ARTEN.map(q => MULT[q][r])))]))])); // was man von dieser Waffe gegen diese Ruestung im Schnitt erwarten darf
const ln = Math.log, pz = f => Math.round(Math.abs(f - 1) * 100) + ' %', zahl = v => String(Math.round(v * 10) / 10).replace('.', ','), ZW = ['', 'einem', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'], wort = n => ZW[n] || String(n), viele = (n, eins, mehr) => `${wort(n)} ${n === 1 ? eins : mehr}`;
const gross = t => t[0].toUpperCase() + t.slice(1), RANG = ['Neulinge', 'Erprobte', 'Veteranen', 'Meister'], SCHWER = { waffe: 1.6, reiter: 1.6, anritt: 2, weite: 0.85, nah: 0.55, treffer: 1.4, zahl: 1.9, rang: 1.4, kunst: 1.2, schule: 1.4, mauer: 1.3, feuer: 1.9 }; // Abgleich je Sorte an rund 300 gemessenen Paarungen: die Summe nennt in neun von zehn Faellen den Sieger
const bild = q => { const d = trained(q.t, q.s, q.gr), S = school(q.t, q.s), fern = !!d.rng; return { q, d, S, fern, n: q.n, z: traits(q.t, q.s, q.gr), F: q.gr > 2 && S?.feat && !S.feat.immer ? S.feat : null, g: GRADES[q.gr], u: UNITS[q.t], art: fern ? d.rtype : d.type, cd: fern ? d.rcd : d.cd, r: d.armor }; };
const hieb = (X, Y, nah) => (nah || !X.fern ? X.d.dmg : X.d.rdmg) * (MULT[nah ? X.d.type : X.art]?.[Y.r] ?? 1) * (Y.d.mount && X.d.vsMount ? X.d.vsMount : 1) * X.g.atk * Y.g.def; // Schaden eines Treffers von X an Y
export function gruende(a, b, { ort = 'boden' } = {}) { // alle Gruende, ungeordnet: { t: Satz, gut: 'a' | 'b', w: Gewicht, art: Sorte }
  a = seite(a); b = seite(b); if (!a.n || !b.n) { const [i, j] = gleichstand(a, b, { ort }); a.n ||= i; b.n ||= j; } const A = bild(a), B = bild(b), L = [], gleich = a.t === b.t, mauer = ort === 'mauer', add = (gut, art, w, t) => { w *= SCHWER[art]; if (w > 0.03) L.push({ t, gut, w: Math.round(w * 100) / 100, art }); };
  const nenne = X => (!gleich ? X.u.pl : X.S && a.s !== b.s ? X.S.n : a.gr !== b.gr ? RANG[X.q.gr] : a.s !== b.s ? 'Ungeschulte' : X.u.pl);
  for (const [k, X, Y, o] of [['a', A, B, 'b'], ['b', B, A, 'a']]) {
    const { d, z, S, F, u, n, fern } = X, N = nenne(X), name = S?.n, oben = mauer && k === 'b', m = MULT[X.art]?.[Y.r] ?? 1, e = ln(m / UEBLICH[X.art][Y.r]), P = Math.round(m * 100) + ' %';
    if (!gleich) { // Waffe gegen Ruestung; wie viele Treffer faellen einen Mann
      if (e > 0.1) add(k, 'waffe', e * 0.9, m > 0.9 ? `Gegen ${STOFF[Y.r]} wirken ${WAFFE[X.art]} fast ungebremst.` : `${gross(WAFFE[X.art])} kommen gut durch ${STOFF[Y.r]}: ${P} Wirkung.`); else if (e < -0.1) add(o, 'waffe', -e * 0.9, `${STOFF[Y.r]} hält ${WAFFE[X.art]} auf: Nur ${P} kommen durch.`);
      const x = Math.max(1, Math.ceil(Y.u.hp / hieb(X, Y))), y = Math.max(1, Math.ceil(X.u.hp / hieb(Y, X))), f = ln(y * Y.cd / (x * X.cd)) * 0.45; if (x < y) add(k, 'treffer', f, `${N} fällen einen Gegner mit ${viele(x, 'Treffer', 'Treffern')} und halten selbst ${wort(y)} aus.`); else if (X.cd < Y.cd) add(k, 'treffer', f, `${N} schlagen öfter zu: alle ${zahl(X.cd / 10)} statt ${zahl(Y.cd / 10)} Sekunden.`);
    }
    if (Y.d.mount && d.vsMount) add(k, 'reiter', ln(d.vsMount) * (fern ? 0.6 : 1), `Gegen Reiter zählt jeder ${fern ? 'Wurf' : 'Stoß'} der ${N} ${zahl(d.vsMount)}-fach.`);
    if (d.charge && !Y.z.brace && !mauer) add(k, 'anritt', ln(d.charge) * (Y.d.vsMount ? 0.12 : 0.3), `Der erste Hieb nach dem Anritt zählt ${zahl(d.charge)}-fach.`);
    // Reichweite, Handgemenge, Feuer
    if (fern && !Y.fern) { if (mauer && !oben) add(k, 'mauer', 3.6, `${N} ${X.art === 'javelin' || X.art === 'fire' ? 'werfen' : 'schießen'} hinauf, und oben kann niemand zurückschlagen.`); else { const s = Math.max(1, Math.round(Math.max(0, d.rng - reachOf(Y.d)) / Y.d.spd * 10 / X.cd)), f = s * 0.75 * hieb(X, Y) * n / (Y.n * Y.u.hp) * (z.twin ? 2 * z.twin : 1), W = X.art === 'javelin' || X.art === 'fire' ? 'werfen' : 'schießen'; add(k, 'weite', -ln(1 - Math.min(0.75, f)) * 1.1, `${N} ${W} ${s < 2 ? 'schon einmal' : `etwa ${wort(s)} Mal`}, bevor der Gegner heran ist.`); } }
    else if (fern && Y.fern && d.rng - Y.d.rng >= 1.5) add(k, 'weite', (d.rng - Y.d.rng) * (mauer ? 0.18 : 0.045), `${N} reichen ${zahl(d.rng - Y.d.rng)} Kacheln weiter.`);
    if (!fern && Y.fern && !mauer) add(k, 'nah', ln((n * hieb(X, Y, 1) / d.cd * u.hp * n) / (Y.n * hieb(Y, X, 1) / Y.d.cd * Y.u.hp * Y.n)) * 0.3, `Im Handgemenge haben ${Y.u.pl} wenig entgegenzusetzen.`);
    if (X.art === 'fire' && Y.n > 2) add(k, 'feuer', (0.7 + ln(z.burst || 1)) * (oben ? 0.5 : 1), z.burst ? `${name}: Jeder Topf trifft alle, die beieinander stehen, und reicht ${pz(z.burst)} weiter.` : 'Ein Brandtopf trifft alle, die dicht beieinander stehen.');
    // Zahl, Rang, Meisterstueck
    if (n > Y.n * 1.2) { const q = n / Y.n; add(k, 'zahl', ln(q) * (gleich ? 1.6 : 0.5) * (oben && !fern ? 0.5 : 1), q > 1.7 ? `${n} gegen ${Y.n}: Auf jeden Gegner kommen ${wort(Math.round(q))} Mann.` : `${n} gegen ${Y.n}: ${N} sind in der Überzahl.`); }
    if (X.q.gr > Y.q.gr) add(k, 'rang', ln(X.g.atk / Y.g.atk) + ln(Y.g.def / X.g.def), `${RANG[X.q.gr]} treffen ${pz(X.g.atk / Y.g.atk)} härter und stecken ${pz(X.g.def / Y.g.def)} weniger ein.`);
    if (F && !(F.anritt && mauer)) add(k, 'kunst', F.nach ? (z.parry || 0) * 0.6 : ln(1 + ((F.f || 1) - 1 + (F.z?.sweep && Y.n > 3 ? F.z.sweep[0] * F.z.sweep[1] * 0.5 : 0)) / (F.jede || 4)) + 0.05, `Meisterstück ${F.n}: ${F.d}`);
    if (S) { // Zuege der Schule
      const s = (g, w, t) => add(g, 'schule', w, t), K = S.k || {}, h = (fern ? K.rdmg : K.dmg) || 1, c = X.cd / (fern ? u.rcd : u.cd), v = ln(h / c), Ein = fern ? (X.art === 'arrow' || X.art === 'bolt' ? 'Schuss' : 'Wurf') : 'Hieb';
      if (v > 0.03) s(k, v * 0.9, h > 1.01 && c > 1.01 ? `${name}: seltener, dafür trifft jeder ${Ein} ${pz(h)} härter.` : h > 1.01 ? `${name}: Jeder ${Ein} trifft ${pz(h)} härter.` : `${name}: ${pz(1 / c)} mehr ${fern ? Ein === 'Wurf' ? 'Würfe' : 'Schüsse' : 'Hiebe'} in derselben Zeit.`); else if (v < -0.03) s(o, -v * 0.9, `${name} geht zulasten der Wucht: ${pz(h / c)} weniger Schaden.`);
      if (!Y.fern) { if (z.parry) s(k, -ln(1 - z.parry * (1 - PARRIED)), `${name} wehrt ${Math.round(z.parry * 100)} von 100 Hieben ab.`); if (z.taken < 1) s(k, -ln(z.taken), `${name} steckt ${pz(z.taken)} weniger Schaden ein.`); if (z.taken > 1) s(o, ln(z.taken), `${name} vernachlässigt die Deckung: ${pz(z.taken)} mehr Schaden.`); if (z.wall && n > 3) s(k, -ln(1 - z.wall * 3) * 0.8, `${name}: Drei Nebenleute fangen ${Math.round(z.wall * 300)} % des Schadens ab.`); }
      if (Y.fern && Y.art !== 'fire') { if (z.arrow < 1) s(k, -ln(z.arrow) * 1.2, `${name} hält Geschosse ab: ${pz(z.arrow)} weniger Wirkung.`); if (z.arrow > 1) s(o, ln(z.arrow), `${name} steht offen im Beschuss: ${pz(z.arrow)} mehr Wirkung.`); if (z.pavise) s(k, -ln(z.pavise) * 0.55, `${name}: Beim Spannen fängt das Brett ${pz(z.pavise)} der Geschosse ab.`); }
      if (Y.d.mount && z.brace) s(k, ln(z.brace) + 0.25, `${name}: Der Anritt verpufft, und im Stand sitzt jeder Stoß ${pz(z.brace)} härter.`);
      if (z.sweep && Y.n > 2) s(k, ln(1 + z.sweep[0] * z.sweep[1] * 0.8), `${name} trifft mit jedem Hieb ${z.sweep[0] > 1 ? `${wort(z.sweep[0])} weitere` : 'einen Zweiten'} mit.`);
      if (z.stagger) s(k, z.stagger / Y.d.cd * 0.45, `${name} bringt den Gegner jedes Mal ${zahl(z.stagger / 10)} Sekunden aus dem Tritt.`); if (z.push && !Y.d.mount) s(k, 0.08, `${name} drängt den Gegner zurück, bevor er zuschlägt.`); if (z.fury) s(k, z.fury * 0.32, `${name}: Je mehr Wunden, desto härter die Hiebe, bis +${Math.round(z.fury * 100)} %.`);
      if (z.flank && n > 1) s(k, ln(z.flank) * 0.5, `${name}: ${pz(z.flank)} mehr Schaden an Gegnern, die gerade abgelenkt sind.`); if (z.aimed) s(k, ln(z.aimed) * 0.3, `${name}: Der erste Schuss sitzt ${pz(z.aimed)} härter.`); if (z.twin) s(k, ln(2 * z.twin), `${name}: Jeder Wurf bringt zwei Geschosse.`);
      if (fern && S.p?.rng > 0 && !(Y.fern && d.rng - Y.d.rng >= 1.5)) s(k, S.p.rng * 0.045, `${name} reicht ${zahl(S.p.rng)} Kacheln weiter als gewöhnlich.`); if (S.p?.reach && !Y.fern) s(k, S.p.reach * 0.25, `${name}: Der erste Stoß kommt aus größerer Entfernung.`);
    }
    if (oben) { // b steht auf der Mauer
      if (Y.fern) add(k, 'mauer', -ln(COVER.merlon) * 0.6, `Zinnen decken: Von unten kommen nur ${Math.round(COVER.merlon * 100)} % der Wucht an.`); else if (Y.d.climbs) { add(o, 'mauer', 0.2, `${Y.u.pl} brauchen keine Leitern und kommen überall hinauf.`); add(k, 'mauer', 0.6, 'Über die Mauer kommt immer nur einer nach dem anderen.'); } else { add(k, 'mauer', 0.3, 'Über die Leitern kommt immer nur einer nach dem anderen herauf.'); if (d.can?.includes('push')) add(k, 'mauer', 0.35, `${u.pl} stoßen Leitern wieder um.`); }
      if (fern && !Y.fern) add(k, 'mauer', 0.5, `${N} schießen von oben, solange niemand hinaufkommt.`);
    }
  }
  return L.sort((p, q) => q.w - p.w);
}
// Die wichtigsten Gruende fuer den Sieger und dazu das beste Gegenargument. sieger ('a' | 'b') aus einer Messung, sonst nach den Gewichten geschaetzt. Zwei voellig gleiche Seiten → []
export function warum(a, b, { ort = 'boden', sieger = null, n = 3 } = {}) {
  const L = gruende(a, b, { ort }), s = { a: 0, b: 0 }; for (const g of L) s[g.gut] += g.w; const vorn = sieger === 'a' || sieger === 'b' ? sieger : s.a >= s.b ? 'a' : 'b', P = L.filter(g => g.gut === vorn), Q = L.filter(g => g.gut !== vorn), R = P.slice(0, Q.length ? n - 1 : n); if (Q.length && R.length < n) R.push(Q[0]); for (const g of L) if (R.length < n && !R.includes(g)) R.push(g); return R;
}
