// Kapitel 1: Hunger als Ziel. Zehn Schornsteine zeigen den Vorrat der Burg. Futterholer und Schiffe zünden sie wieder an, der Ring lässt sie ausgehen.
// Zustand in w.flags.h, reines JSON. Spieler: 0 Samländer, 1 Burg, 2 Kreuzfahrer. Gerechnet wird alle 10 Takte. Zahlen in STUFE und Z.
import { UNITS } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { FOODS } from '../data/goods.js';
import { orderUnits } from './army.js';
import { spawnWave } from './events.js';
import { finish } from './mission.js';
import { stelle, abschnitt, seit, heute, tagZahl } from './preussen-kalender.js';
import { hyp } from './unit.js';
import { TER } from '../data/terrain.js';
import { zonenGrund } from './bauzone.js';
import { BURG, TORE, STADT, HOF, WALD, ANLEGER, BRUECKE, TOR, DOERFER, FURTEN, PLAETZE, ZIELE, pregel } from '../data/preussen/karten-kap1.js';

// je Schwierigkeit 1..3: Verbrauch, Takte zwischen Ausfällen, Köpfe je Ausfall, Entsatzheer
const STUFE = [null, { zehr: 1.18, pause: 430, kopf: -1, heer: 0.7, ertrag: 0.75 }, { zehr: 1, pause: 370, kopf: 0, heer: 1, ertrag: 0.9 }, { zehr: 0.94, pause: 340, kopf: 1, heer: 1.2, ertrag: 1 }];
export const Z = {
  zehr: 4.3e-6, essen: 0.27, schiff: 1.4, leute: [0, 84, 76, 66],
  // Werk: Platz in Schritten vor der Mauer, Abstand zum nächsten Werk
  abstand: [26, 54], stadt: 26, unter: 32,
  // Zaun: Pfähle in so vielen der zwölf Himmelsrichtungen, höchstens so weit vom Turm. Wer in diesem Umkreis steht, gehört zur Besatzung
  zaun: 10, hof: 12, werkMann: 4, stark: 8,
  // Stellen: Umkreis eines Werks, Takte, die ein Trupp festhängt, und wievielmal stärker die Besatzung sein muss, damit er umkehrt
  werkSicht: 16, halt: 180, uebermacht: 1.5, raus: 6, luft: 8,
  // Futterholer: Vorwarnung, spätester Beginn des ersten Trupps und sein Tempo, Meldeschwelle vor der Mauer
  warnung: 150, erster: 1500, lehrTempo: 1.5, melden: 21,
  // Dichte der Trupps im Winter und im Frühjahr (mal STUFE.pause), was ein Trupp im Winter heimbringt (mal STUFE.ertrag), ab dem wievielten zwei Tore zugleich aufgehen, und was ein gefangener Trupp an Essen bei sich hat
  takt: [0.65, 1.1], ernte: 0.7, doppelt: 3, doppelP: 0.2, stille: 60, beute: 5,
  // Nacht: Hörweite um die Burgmitte, so viele dürfen darin laufen, Lärm je Mann und Sekunde darüber, Höchstwert, Abklingen, Warnung
  hoer: 60, leise: 15, laerm: 0.3, laermMax: 5, ruhe: 1.5, laermWarn: 50, glut: 600,
  // Nach dem Alarm: Takte bis zum Morgen und Anteil des Heers, das erst die leeren Werke absucht. Kalgen: so lange halten, geweckte Familien laufen schneller. Wer verschläft, wird so lange gejagt
  eile: 1200, suche: 0.35, halten: [900, 450], jagd: 2000,
  // Vorrat, der nach der Nacht neu in die Burg kommt: unbemerkt fort, bemerkt, verschlafen
  nachschub: [2.5, 3.5, 6.5],
  boot: 16, bruecke: 60, wache: 10, quednau: [450, 1200],
  // Takte je Tag, sobald im Winter alles getan ist, vor und nach der Frage am 5. Januar (ihre Frist soll vor der Nacht enden), und so viele Trupps muss die Burg bis dahin geschickt haben
  kurzeTage: [34, 58], trupps: 5,
};
const ST = w => STUFE[w.opt.difficulty] || STUFE[2], H = w => w.flags.h, klemm = (v, a, b) => Math.max(a, Math.min(b, v));
const LAGER = [44, 58]; // Lager der Kreuzfahrer nördlich der Stadt, ihre Wachen hören 18 Schritt weit
const TORNAME = { n: 'Am Nordtor', w: 'Am Westtor', s: 'An der Wasserpforte' };
const RICHTUNG = ['Ostwerk', 'Südostwerk', 'Südwerk', 'Südwestwerk', 'Westwerk', 'Nordwestwerk', 'Nordwerk', 'Nordostwerk'];
const sag = (w, who, txt, x, z) => w.emit('say', { who, txt, x, z }), melde = (w, id, txt, lvl = 1, x, z) => w.emit('msg', { pl: 0, id: 'pr:' + id, lvl, x, z, txt, bild: lvl > 2 ? 'angriff' : lvl > 1 ? 'warnung' : 'hinweis' });
const lebt = (w, ids) => ids.map(i => w.unit(i)).filter(u => u && u.hp > 0 && !u.rm), mitte = L => [L.reduce((a, u) => a + u.x, 0) / L.length, L.reduce((a, u) => a + u.z, 0) / L.length];
const fremd = w => new Set(H(w).monte?.ids || []), leute = w => { const g = fremd(w); return w.units.filter(u => u.pl === 0 && u.mil && u.u !== 'lord' && u.hp > 0 && !u.rm && !g.has(u.id)); };
const nah = (L, x, z, r) => L.filter(u => hyp(u.x - x, u.z - z) <= r), schick = (w, pl, L, x, z, o = 'move') => L.length && orderUnits(w, { pl, ids: L.map(u => u.id), o, x, z, quiet: 1 });
const brot = p => FOODS.reduce((a, g) => a + p.goods[g], 0), geduld = (w, n) => { const h = H(w); h.geduld = klemm(h.geduld + n, 0, 100); };
export function iss(p, n) { let r = n; for (const g of FOODS) { const v = Math.min(p.goods[g], r); p.goods[g] -= v; r -= v; if (r <= 1e-9) return 0; } return r; }

export function start(w) {
  w.flags.h = { akt: 1, k: 10, maul: 320, mann: 64, pferde: 1, tief: 0, geduld: 70, wk: [], zug: [], nr: 0, nz: Z.erster, an: null, schlecht: {}, boote: [], schiff: [], ns: 0, bohr: 0, nb: 0, turm: 0, bruecke: 0, bau: 0, wind: { r: 1, bis: 0, an: 0 }, wochen: 0, null: 0, frei: 0,
    z: { holer: 0, gestellt: 0, durch: 0, schiffe: 0, gekapert: 0, vorbei: 0, bohrungen: 0, boote: 0, ausfall: 0, tote: 0, heim: 0, gerettet: 0, start: 0, tage: 0 } };
  bauzone(w);
}
const kitchenIds = w => w.blds.filter(b => b.pl === 1 && b.t === 'bakery').map(b => b.id).slice(0, 10);

// The opening precedes the first tick that registers the castle's working kitchens.
export function cookingFires(w) {
  return (H(w).kueche || kitchenIds(w)).slice(0, rauch(w)).map(id => w.bld(id)).filter(Boolean);
}
function einrichten(w) { // erster Takt: Küchen merken, Vorräte ausgeben
  const h = H(w), p = w.pl[0]; h.kueche = kitchenIds(w); h.stadtwache = w.units.filter(u => u.pl === 1 && u.mil && hyp(u.x - STADT.x, u.z - STADT.z) < 18).map(u => u.id); for (const u of lebt(w, h.stadtwache)) u.st = 'hold'; /* elf Mann hinter einem Zaun laufen niemandem über das Feld nach */ h.stadthaus = w.blds.filter(b => b.pl === 1 && b.t === 'house' && hyp(b.cx - STADT.x, b.cz - STADT.z) < 20).map(b => b.id);
  Object.assign(p.goods, { wood: 130, cheese: 60, meat: 40, fish: 30 }); for (const id of w.sites) { const b = w.bld(id); b.pl = 0; } h.z.start = leute(w).length; h.da = 1; w.flags.meide = [BURG.x0, BURG.z0, BURG.x1, BURG.z1, 21, 5, STADT.x - 12, STADT.z - 10, STADT.x + 12, STADT.z + 11, 17, 7]; /* wer zum Westwerk soll, läuft nicht mitten durch die feindliche Stadt */ for (let i = 0; i < w.N * w.N; i++) w.nav.initTile(i); w.nav.reset();
}
export function wert(w, f) { const h = H(w); return f === 'werke' ? h.wk.filter(k => k.ok).length : f === 'schorn' ? rauch(w) : f === 'aus' ? 10 - rauch(w) : f === 'akt' ? h.akt : f === 'stadt' ? (h.stadtweg ? 1 : 0) : f === 'maenner' ? (h.frei || (h.akt === 2 && h.nacht?.ph) ? 99 : leute(w).length) : f === 'boote' ? h.boote.length : f === 'bruecke' ? (h.bruecke ? 1 : 0) : f === 'geraeumt' ? (h.nacht?.weg ? 1 : 0) : f === 'kalgen' ? (h.nacht?.halt || 0) : f === 'wald' ? (h.nacht?.imWald || 0) : f === 'frei' ? h.frei : f === 'gekapert' ? h.z.gekapert : f === 'ueberstanden' ? (h.bruecke && h.z.ausfall && !h.los ? 1 : 0) : f === 'warnZiel' ? (nah(leute(w), DOERFER.quednau[0], DOERFER.quednau[1], 14).length >= 10 ? 1 : 0) : f === 'tuerme' ? tuerme(w).filter(Boolean).length : h[f] ?? 0; }
export const rauch = w => klemm(Math.ceil(H(w).k - 1e-6), 0, 10);
// Schornsteine je Takt. Im Fluss- und Brückenakt vergehen je Takt mehr Tage, deshalb zehrt es dort schneller
const zehr = w => { const h = H(w); return (160 + h.maul / 2) * Z.zehr * ST(w).zehr * (h.akt >= 4 ? 1.1 : 1); };
const speise = h => (h.k > 6 ? 'Korn' : h.k > 4 ? 'das Vieh' : h.k > 2 ? 'die Pferde' : h.k > 0.01 ? 'die Häute' : 'nichts mehr');


// Abstand zur Burgmauer: näher als gut zwanzig Schritt schießen die Armbrüste
export const vorMauer = (x, z) => hyp(Math.max(BURG.x0 - x, 0, x - BURG.x1), Math.max(BURG.z0 - z, 0, z - BURG.z1));
// Wo Ausgucke in diesem Kapitel stehen dürfen. Die Bauprüfung in world.js liest dieselben Zahlen wie Tafel und Text
function bauzone(w) {
  w.flags.bauzone = {
    t: 'lookout', kasten: [BURG.x0, BURG.z0, BURG.x1, BURG.z1], von: Z.abstand[0], bis: Z.abstand[1], unter: Z.unter,
    nah: `In Reichweite der Armbrüste, mindestens ${Z.abstand[0]} Schritt vor die Mauer`,
    weit: `Zu weit von der Burg, höchstens ${Z.abstand[1]} Schritt vor die Mauer`,
    dicht: 'Zu dicht am nächsten Werk',
    sperr: H(w).stadtweg ? [] : [[STADT.x, STADT.z, Z.stadt, 'In Reichweite der Schützen in der Stadt']],
    frei: ['n', 's'].map(k => [BRUECKE[k][0] + 1, BRUECKE[k][1] + 1, 7]),
  };
}
// ---------- Werke ----------
// Wohin jemand geschickt ist: Der Auftrag nennt einen Knoten der Wegkarte
const hin = (w, u) => (/^a?move$/.test(u.o?.k) && u.o.n >= 0 && u.o.n < w.N * w.N ? [u.o.n % w.N, (u.o.n / w.N) | 0] : null);
const amWerk = (k, x, z) => Math.max(Math.abs(x - k.x), Math.abs(z - k.z)) <= Z.hof;
// Kampfkraft in Spießknechten: Reiter zählen dreifach, Werfer und Schützen anderthalbfach
const kraft = L => L.reduce((a, u) => a + (UNITS[u.u].mount ? 3 : UNITS[u.u].rng ? 1.5 : 1), 0);
// Kommt man vom Turm aus durch den Zaun ins Freie? Ein Ring ohne Lücke sperrt die eigene Besatzung aus
function offen(w, b) {
  const frei = i => !w.wk[i] && (w.occ[i] === b.id || !w.nav.solid[i]);
  const start = [[2, 0], [-1, 0], [0, -1], [0, 2], [2, 1]].map(([x, z]) => w.idx(b.x + x, b.z + z)).find(frei);
  if (start === undefined) return false;
  const S = [start], da = new Set(S);
  while (S.length) {
    const i = S.pop(), x = i % w.N, z = (i / w.N) | 0;
    if (Math.max(Math.abs(x - b.x), Math.abs(z - b.z)) > Z.hof + 2) return true;
    for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = w.idx(x + a, z + c);
      if (w.inside(x + a, z + c) && !da.has(j) && frei(j)) { da.add(j); S.push(j); }
    }
  }
  return false;
}
// Eigene Pfähle rings um einen Turm: [x, z, Kachel]
function pfaehle(w, b) {
  const P = [];
  for (let z = b.z - Z.hof + 1; z <= b.z + Z.hof; z++) for (let x = b.x - Z.hof + 1; x <= b.x + Z.hof; x++) {
    const i = w.idx(x, z);
    if (w.inside(x, z) && w.wk[i] === 1 && w.wown[i] === 0) P.push([x, z, i]);
  }
  return P;
}
function eingang(w, b, name) {
  const P = pfaehle(w, b).sort((a, c) => hyp(a[0] - b.x, a[1] - b.z - 9) - hyp(c[0] - b.x, c[1] - b.z - 9));
  for (const [x, z, i] of P.slice(0, 6)) {
    const k = w.wk[i], v = w.whp[i];
    w.clearWall(i, true);
    if (offen(w, b)) { melde(w, 'eingang', `${name}: Der Zaun hatte keinen Eingang. Jetzt hat er einen.`, 1, b.cx, b.cz); return; }
    w.wk[i] = k; w.wown[i] = 0; w.whp[i] = v; w.nav.refresh(i); w.emit('wall', { x, z });
  }
}
// Zwölf Richtungen um den Turm. Ein Zaun zählt, wo er steht, gleich wie weit er gezogen ist
const HIMMEL = ['Osten', 'Süden', 'Westen', 'Norden'];
function zaunstand(w, b) {
  const da = new Set(pfaehle(w, b).map(([x, z]) => Math.round(Math.atan2(z + 0.5 - b.cz, x + 0.5 - b.cx) / (Math.PI / 6) + 12) % 12)), fehlt = [0, 0, 0, 0];
  for (let i = 0; i < 12; i++) if (!da.has(i)) fehlt[Math.round(i / 3) % 4]++;
  const n = Math.max(...fehlt);
  return { n: da.size, wo: da.size ? HIMMEL.filter((_, i) => fehlt[i] === n).slice(0, 2).join(' und ') : '' };
}
// Länge des Wegs, den jemand noch vor sich hat, in Takten
function restweg(w, u, x, z) {
  let a = [u.x, u.z], s = 0;
  const P = u.path ? u.path.slice(u.pi).map(n => [n % w.nav.S % w.N + 0.5, ((n % w.nav.S / w.N) | 0) + 0.5]) : [];
  for (const q of P.length ? P : [[x, z]]) { s += hyp(q[0] - a[0], q[1] - a[1]); a = q; }
  return s / UNITS[u.u].spd * 10 * (P.length ? 1 : 1.3);
}
const etwa = t => Math.max(5, Math.round(t / 50) * 5); // Sekunden, auf fünf gerundet
function werke(w) {
  const h = H(w), L = leute(w), alt = new Map(h.wk.map(k => [k.b, k])), W = [];
  for (const b of w.blds) {
    if (b.pl !== 0 || b.t !== 'lookout' || b.prog < 1 || tuermAn(b)) continue;
    const v = alt.get(b.id), k = { b: b.id, x: b.cx, z: b.cz, name: '', raus: v?.raus || [], ok: 0, warte: 0, okT: v?.okT };
    k.name = RICHTUNG[Math.round(Math.atan2(b.cz - BURG.z, b.cx - BURG.x) / (Math.PI / 4) + 8) % 8];
    if (W.some(q => q.name === k.name)) k.name = 'Zweites ' + k.name;
    const drin = new Set([...L.filter(u => amWerk(k, u.x, u.z)), ...lebt(w, k.raus)]), S = [...drin], zaun = zaunstand(w, b);
    const kommt = L.filter(u => { const q = !drin.has(u) && hin(w, u); return q && amWerk(k, ...q); });
    k.n = S.length; k.kraft = kraft(S); k.kommt = kommt.length; k.zaun = zaun.n;
    k.rest = kommt.length ? Math.max(...kommt.map(u => restweg(w, u, k.x, k.z))) : 0;
    const d = vorMauer(b.cx, b.cz), zuNah = d < Z.abstand[0], zuWeit = d > Z.abstand[1], dicht = W.some(q => !q.nie && hyp(q.x - b.cx, q.z - b.cz) < Z.unter);
    k.nie = zuNah || zuWeit || dicht ? 1 : 0;
    k.why = zuNah ? 'in Reichweite der Armbrüste, abreißen' : zuWeit ? 'zu weit weg, abreißen' : dicht ? 'zu dicht am nächsten Werk, abreißen'
      : b.burn > 0.05 ? 'brennt'
      : zaun.n < Z.zaun ? `Zaun ${zaun.n ? `zu ${Math.round(zaun.n / Z.zaun * 10) * 10} %, offen nach ${zaun.wo}` : 'fehlt ringsum'}`
      : k.n >= Z.werkMann ? '' : k.n + k.kommt >= Z.werkMann ? `${k.kommt} Mann unterwegs, noch etwa ${etwa(k.rest)} s` : `braucht ${Z.werkMann} Mann (${k.n})`;
    k.fehlt = k.nie ? 'platz' : k.why.startsWith('Zaun') ? 'zaun' : k.why.startsWith('braucht') ? 'mann' : '';
    k.warte = k.why && !k.fehlt ? 1 : 0; k.ok = k.why ? 0 : 1;
    if (k.ok) k.okT = w.t;
    if (zaun.n >= Z.zaun && k.n < Z.werkMann && w.t % 50 === 5 && !offen(w, b)) eingang(w, b, k.name);
    W.push(k);
  }
  h.wk = W;
  if (W.some(k => k.ok)) h.erstes ||= w.t;
  const g = w.mission?.goals.find(q => q.f === 'werke' && !q.done);
  if (!g) return;
  if (W.length && g.kurz) { delete g.ui; delete g.kurz; } // der Fingerzeig auf den Ausguck hat seinen Dienst getan, ab hier führt die Tafel
  const halb = halbesWerk(w), P = halb ? { x: halb.x, z: halb.z, n: halb.name } : freiePlaetze(w)[0];
  if (P) g.wo = { x: P.x, z: P.z, n: P.n }; else delete g.wo;
}
const halbesWerk = w => H(w).wk.find(k => k.fehlt && !k.nie);
const falsch = w => H(w).wk.find(k => k.nie);
// Abgesteckte Plätze, an denen noch nichts steht und die auch jetzt erlaubt sind
const freiePlaetze = w => PLAETZE.map(p => ({ x: p.x + 1, z: p.z + 1, n: p.n, bx: p.x, bz: p.z }))
  .filter(p => !w.blds.some(b => b.pl === 0 && b.t === 'lookout' && !tuermAn(b) && vorMauer(b.cx, b.cz) >= Z.abstand[0] && vorMauer(b.cx, b.cz) <= Z.abstand[1] && hyp(b.cx - p.x, b.cz - p.z) < Z.unter));
// Wird Quednau gerade gehalten? Wer dort steht, bleibt dort
const wartetQuednau = w => w.flags.warn && !w.flags.quednauFrei && !w.flags.quednauWeg;
// Fußvolk ohne Auftrag, das weder in einem Werk noch am Anleger, an der Brücke oder in Quednau steht
const frei = w => leute(w).filter(u => !(wartetQuednau(w) && hyp(u.x - DOERFER.quednau[0], u.z - DOERFER.quednau[1]) < 14) && !u.o && !u.tg && !UNITS[u.u].mount && !H(w).wk.some(k => !k.nie && amWerk(k, u.x, u.z)) && hyp(u.x - ANLEGER.x, u.z - ANLEGER.z) > 13 && hyp(u.x - BRUECKE.x, u.z - pregel(BRUECKE.x)) > 22);
const tuermAn = b => ['n', 's'].some(k => hyp(b.cx - BRUECKE[k][0] - 1, b.cz - BRUECKE[k][1] - 1) < 7);
const tuerme = w => ['n', 's'].map(k => w.blds.find(b => b.pl === 0 && b.t === 'lookout' && b.prog >= 1 && hyp(b.cx - BRUECKE[k][0] - 1, b.cz - BRUECKE[k][1] - 1) < 7));

// ---------- Stellen ----------
// Kommt ein Trupp in den Umkreis eines besetzten Werks, rückt ein Teil der Besatzung aus und stellt ihn. Er bleibt stehen und wehrt sich.
// Nach Z.halt Takten kehrt er vor einer starken Besatzung um, eine schwache hält ihn nur auf. Fangen müssen ihn die Reiter.
function ausruecken(w) {
  const h = H(w);
  for (const k of h.wk) {
    const R = lebt(w, k.raus), q = k.ok || R.length ? h.zug.find(q => stellbar(w, k, q)) : null;
    if (q) stelleTrupp(w, k, q, R);
    else if (R.length) { schick(w, 0, R, k.x, k.z + 3); k.raus = []; }
  }
  for (const q of h.zug) if (q.halt && !h.wk.some(k => k.b === q.halt.b && (k.ok || k.raus.length))) weiter(w, q); // das Werk ist gefallen
}
// Wer einem Trupp nachsetzt, kehrt um, sobald der unter der Mauer ist: Dort treffen die Armbrüste, und zu holen gibt es nichts mehr
function ablassen(w) {
  const T = new Set(H(w).zug.flatMap(q => lebt(w, q.ids)).filter(u => vorMauer(u.x, u.z) < Z.melden).map(u => u.id));
  const R = T.size ? leute(w).filter(u => UNITS[u.u].mount && vorMauer(u.x, u.z) < Z.melden + 3 && (T.has(u.o?.k === 'att' ? u.o.id : 0) || ((!u.o || u.o.k === 'amove') && T.has(u.tg)))) : [];
  if (!R.length) return;
  const [x, z] = mitte(R), mx = klemm(x, BURG.x0, BURG.x1), mz = klemm(z, BURG.z0, BURG.z1), d = hyp(x - mx, z - mz) || 1;
  schick(w, 0, R, mx + (x - mx) / d * (Z.abstand[0] + 8), mz + (z - mz) / d * (Z.abstand[0] + 8));
  melde(w, 'ablassen', 'Die Reiter lassen ab. Unter der Mauer treffen die Armbrüste.', 1, x, z);
}
function stellbar(w, k, q) {
  if (q.halt) return q.halt.b === k.b;
  const L = lebt(w, q.ids);
  if (!L.length || q.ph === 3 || q.leer || q.vorbei?.includes(k.b)) return false;
  const [x, z] = mitte(L);
  return hyp(x - k.x, z - k.z) < Z.werkSicht && vorMauer(x, z) > Z.melden;
}
function weiter(w, q) {
  for (const u of lebt(w, q.halt?.still || [])) if (u.st === 'hold') u.st = 'defend';
  q.halt = null; for (const u of lebt(w, q.ids)) u.st = q.ph === 1 ? 'hold' : 'defend';
}
const starkGenug = (w, k, L) => k.kraft >= Z.uebermacht * kraft(L);
function stelleTrupp(w, k, q, R) {
  const L = lebt(w, q.ids), [x, z] = mitte(L);
  if (!q.halt) {
    q.halt = { b: k.b, ab: w.t, bis: w.t + Z.halt }; q.gesehen = 1;
    orderUnits(w, { pl: 1, ids: L.map(u => u.id), o: 'stop' }); for (const u of L) u.st = 'hold';
    melde(w, 'gesehen', `${k.name} stellt Futterholer, unterwegs ${ZIELE[q.ziel].wort}. ${starkGenug(w, k, L) ? 'Gleich schicken sie den Trupp heim.' : 'Lange halten sie ihn nicht auf, schick Reiter!'}`, 2, x, z);
  }
  // Solange der Trupp steht, stürmt niemand von selbst aus dem Werk. Danach verteidigt jeder wieder wie vorher
  for (const u of leute(w)) if (u.st === 'defend' && !UNITS[u.u].mount && !u.o && amWerk(k, u.x, u.z)) { u.st = 'hold'; (q.halt.still ||= []).push(u.id); }
  if (!R.length) {
    // Werfer und Schützen gehen zuerst hinaus, sie treffen den Trupp auch auf Abstand
    const S = leute(w).filter(u => amWerk(k, u.x, u.z) && !u.o && !u.tg && !UNITS[u.u].mount).sort((a, b) => (UNITS[b.u].rng ? 1 : 0) - (UNITS[a.u].rng ? 1 : 0) || a.id - b.id);
    R = S.slice(0, Math.max(2, Math.min(Z.raus, S.length - 2))); k.raus = R.map(u => u.id);
  }
  // Auf Spießlänge stehen bleiben und niemanden vorbeilassen. Zugehen müssen die Reiter, so kostet das Stellen kaum Leute
  const d = hyp(k.x - x, k.z - z) || 1;
  if (!q.halt.da) { q.halt.da = 1; schick(w, 0, R, x + (k.x - x) / d * Z.luft, z + (k.z - z) / d * Z.luft); }
  if (w.t < q.halt.bis) return;
  weiter(w, q);
  if (starkGenug(w, k, L)) { q.leer = q.heim = 1; umkehren(w, q); melde(w, 'kehrtum', `${k.name}: Sie lassen die leeren Säcke hängen und kehren um.`, 1, x, z); }
  else { (q.vorbei ||= []).push(k.b); laufen(w, q); melde(w, 'durchbruch', `${k.name}: Sie sind vorbei. Mit ${Z.stark} Mann schickt ein Werk sie heim.`, 2, x, z); }
}
// ---------- Futterholer ----------
// Welche besetzten Werke sehen den Weg zu diesem Ziel?
const amWeg = (w, k) => H(w).wk.filter(q => q.ok && strecke(ZIELE[k].weg).some(([x, z]) => vorMauer(x, z) > Z.melden && hyp(x - q.x, z - q.z) < Z.werkSicht));
// Punkte im Abstand von höchstens vier Schritt
function strecke(P) {
  const S = [P[0]];
  for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [x, z] = P[i], n = Math.ceil(hyp(x - a, z - b) / 4); for (let k = 1; k <= n; k++) S.push([a + (x - a) * k / n, b + (z - b) * k / n]); }
  return S;
}
const offenesZiel = (w, k) => (k === 'stadt' ? !H(w).stadtweg : k === 'heide' || k === 'wiesen' || w.sites.some(id => w.bld(id).name === ZIELE[k].n));
// Die Lücken im Ring: Ziele, zu denen kein Werk den Weg sieht
const luecken = w => Object.keys(ZIELE).filter(k => offenesZiel(w, k) && !amWeg(w, k).length);
// Wie gefährlich ist der Weg für die Burg? Werke zählen am meisten, dazu alle, die sonst am Weg stehen
function gefahr(w, k) {
  const W = amWeg(w, k), S = ZIELE[k].weg.filter(([x, z]) => vorMauer(x, z) > Z.melden), L = leute(w).filter(u => !W.some(q => amWerk(q, u.x, u.z)));
  return W.reduce((a, q) => a + 3 + Math.min(12, q.kraft) * 0.25, 0) + 0.35 * L.filter(u => S.some(([x, z]) => hyp(u.x - x, u.z - z) < 13)).length;
}
const laufen = (w, q) => {
  const L = lebt(w, q.ids), [x, z] = q.ph === 2 ? [q.x, q.z] : [ZIELE[q.ziel].x, ZIELE[q.ziel].z];
  schick(w, 1, L.filter(u => !u.o && !u.tg), x, z);
  if (q.spd) for (const u of L) if (u.o) u.o.spd = q.spd;
};
function umkehren(w, q) { weiter(w, q); q.ph = 2; q.t = w.t; q.vorbei = []; const L = lebt(w, q.ids); for (const u of L) u.st = 'defend'; schick(w, 1, L, q.x, q.z); }
// Ziel wählen: wo steht am wenigsten im Weg, wo ging es zuletzt gut? Nie gleich zweimal hintereinander denselben Weg
function zielWaehlen(w) {
  const h = H(w); let best = null, bv = 1e9;
  for (const k in ZIELE) {
    if (!offenesZiel(w, k) || h.letzt === k) continue;
    const v = gefahr(w, k) + (h.schlecht[k] || 0) * 1.5 + w.rng.next() * 9 + (h.vorletzt === k ? 5 : 0) - (!h.nr && amWeg(w, k).length ? 40 : 0); // der erste Trupp läuft dem ersten Werk vor die Spieße: daran sieht man, was es tut
    if (v < bv) { bv = v; best = k; }
  }
  if (!best) return;
  const q = ZIELE[best], [x, z] = TORE[q.tor];
  h.an = { ziel: best, ab: w.t + Z.warnung }; h.vorletzt = h.letzt; h.letzt = best;
  melde(w, 'zeichen', `${TORNAME[q.tor]} bellen Hunde. Es geht ${h.vor ? `${q.wort}, das haben uns die Leute von neulich verraten` : `nach ${q.richtung}`}.`, 2, x, z);
  h.vor = Math.max(0, (h.vor || 0) - 1); w.sfx('yelp', x, z);
  if (!h.nr) sag(w, 'gilbirs', 'Hörst du die Hunde? Gleich geht ein Tor auf, und dann laufen sie nach Futter. Das Werk hält sie auf. Fangen müssen sie deine Reiter.', x, z);
}
function truppLos(w) {
  const h = H(w), S = ST(w), q = ZIELE[h.an.ziel], sued = q.tor === 's', x = sued ? 112 : TORE[q.tor][0], z = sued ? Math.round(pregel(112)) + 14 : TORE[q.tor][1], erster = !h.nr;
  const n = klemm(4 + (h.nr > 5 ? 1 : 0) + (h.akt > 2 ? 1 : 0) + S.kopf - (erster ? 1 : 0), 3, 7), matt = h.mann < 9, u = matt ? { militia: n } : { spearman: n };
  if (h.pferde && h.nr > 3 && w.rng.chance(0.4)) u.knight = 1;
  if (h.akt > 2 && w.rng.chance(0.5)) u.xbowman = 1;
  const ids = spawnWave(w, { pl: 1, units: u, x, z, go: 0 });
  for (const e of lebt(w, ids)) { e.st = 'defend'; e.lau = 1; }
  const t = { ids, ziel: h.an.ziel, n: ids.length, ph: 0, t: w.t, x, z, ...(erster ? { spd: Z.lehrTempo } : null) };
  h.zug.push(t); laufen(w, t); h.z.holer++; h.nr++; h.an = null;
  const zwei = h.nr > Z.doppelt && h.zug.length < 2 && w.rng.chance(Z.doppelP); // zwei Tore kurz nacheinander: Die Reiter können nur zu einem
  h.nz = w.t + Math.round((zwei ? 90 : S.pause * Z.takt[h.akt > 2 ? 1 : 0]) * (matt ? 1.3 : 1) * (0.85 + 0.3 * w.rng.next()));
}
function heimgekehrt(w, q, L) {
  const h = H(w); q.ph = 3; q.tot = q.n - L.length; for (const u of L) u.rm = 1;
  h.schlecht[q.ziel] = q.leer ? (h.schlecht[q.ziel] || 0) + 1 : 0;
  if (q.leer) { h.z.gestellt++; geduld(w, 0.5); if (!q.heim) melde(w, 'leer', 'Sie sind zurück, mit leeren Säcken.', 1, q.x, q.z); return; }
  const n0 = rauch(w); h.k = Math.min(10, h.k + ST(w).ertrag * (h.akt > 2 ? 1 : Z.ernte) * L.length / q.n); if (rauch(w) > n0) h.gesagt = rauch(w); h.z.durch++; geduld(w, -1);
  melde(w, 'durch', `Die Säcke waren voll. ${rauch(w) > n0 ? `In der Burg ${rauch(w) > 1 ? `rauchen wieder ${rauch(w)} Schornsteine` : 'raucht wieder ein Schornstein'}.` : 'In der Burg reicht es wieder etwas länger.'}`, 2, q.x, q.z);
}
function holer(w) {
  const h = H(w); if (h.akt === 2 || !h.wk) return;
  if (h.akt === 1 && h.stadtweg && h.nr >= Z.trupps && h.wk.filter(k => k.ok).length > 3) { // der Ring ist zu: Auf den Abend muss jetzt keiner mehr lange warten
    const tag = Z.kurzeTage[seit(w, '1262-01-05') ? 1 : 0]; if (w.flags.kal.tag !== tag) abschnitt(w, heute(w), tag);
  }
  if (h.erstes && !h.nr && !h.an) h.nz = Math.min(h.nz, w.t + 40);
  if (h.akt === 1 && h.nr && !h.an && !h.zug.some(q => !q.leer)) h.nz = Math.min(h.nz, w.t + Z.stille); // im Winter liegt nie lange Ruhe über dem Ring
  if (!h.an && w.t >= h.nz && h.zug.length < 3) zielWaehlen(w);
  if (h.an && w.t >= h.an.ab) truppLos(w);
  for (const q of h.zug) {
    const L = lebt(w, q.ids), z = ZIELE[q.ziel];
    if (!L.length) { q.ph = 3; h.z.gestellt++; h.schlecht[q.ziel] = (h.schlecht[q.ziel] || 0) + 1; geduld(w, 1.5); w.give(0, 'cheese', Z.beute); melde(w, 'gestellt', h.z.beute ? 'Gefangen. Ihre Vorräte essen jetzt wir.' : 'Gefangen. Niemand von ihnen bringt etwas heim, und was sie bei sich hatten, essen jetzt wir.', 1, q.mx ?? z.x, q.mz ?? z.z); h.z.beute = 1; continue; }
    const [x, y] = mitte(L); q.mx = x; q.mz = y;
    if (!q.gesehen && vorMauer(x, y) > Z.melden) { q.gesehen = 1; if (!amWeg(w, q.ziel).length) melde(w, 'luecke', `Futterholer laufen ${z.wort}. Dort steht kein Werk, nur Reiter holen sie ein.`, 2, x, y); }
    if (q.ph < 2 && L.length * 2 <= q.n) { q.leer = 1; umkehren(w, q); continue; }
    if (q.halt) { q.t += 10; continue; }
    if (q.ph === 0) {
      if (hyp(x - z.x, y - z.z) < 6 || w.t - q.t > 1500) { q.ph = 1; q.t = w.t; for (const u of L) u.st = 'hold'; melde(w, 'laden', `Sie laden auf: ${z.n}.`, 2, z.x, z.z); }
      else if (w.t % 60 === 5) laufen(w, q);
    } else if (q.ph === 1) { if (w.t - q.t > 160) umkehren(w, q); }
    else if (q.ph === 2) { if (w.t % 60 === 5) laufen(w, q); if (hyp(x - q.x, y - q.z) < 7 || w.t - q.t > 1600) heimgekehrt(w, q, L); }
  }
  for (const q of h.zug) if (q.ph === 3) { const tot = q.tot ?? q.n - lebt(w, q.ids).length; h.mann = Math.max(0, h.mann - tot); h.maul = Math.max(60, h.maul - tot); h.z.tote += tot; }
  h.zug = h.zug.filter(q => q.ph !== 3);
}
// ---------- Stadt ----------
function stadt(w) {
  const h = H(w); if (h.stadtweg || !h.stadtwache.length || lebt(w, h.stadtwache).length) return;
  h.stadtweg = 1; for (const id of h.stadthaus) { const b = w.bld(id); if (b) w.ignite(b, 0.3); }
  w.flags.stadtweg = 1; bauzone(w); geduld(w, 6); w.give(0, 'wood', 40); w.give(0, 'cheese', 20);
}

// ---------- Akt II: die Nacht ----------
const NACHT = 4100; // Takte je Tag in der Nacht: gut vier Minuten von der Vesper bis zum Hellwerden
// Nachts führen die Wege um das Lager der Kreuzfahrer herum, sonst stolpert man auf dem Heimweg über ihre Wachen
function lagerMeiden(w, an) { const q = w.flags.meide; /* nachts schießt die Stadt nicht, da darf der Weg an ihr vorbeigehen */ const stadt = an || H(w).stadtweg ? [] : [STADT.x - 12, STADT.z - 10, STADT.x + 12, STADT.z + 11, 17, 7]; w.flags.meide = [...q.slice(0, 6), ...stadt, ...(an ? [LAGER[0], LAGER[1], LAGER[0], LAGER[1], 23, 8] : [])]; for (let z = LAGER[1] - 24; z < STADT.z + 31; z++) for (let x = LAGER[0] - 24; x < STADT.x + 32; x++) { const i = z * w.N + x; w.nav.initTile(i); w.nav.refresh(i); } w.nav.reset(); }
function nachtAn(w) {
  const h = H(w); h.akt = 2; h.an = null; const g = w.unit(w.pl[0].lordId); if (g) orderUnits(w, { pl: 0, ids: [g.id], o: 'move', x: 198, z: 34, quiet: 1 }); /* der Hauptmann wartet im Wald im Osten */ for (const q of h.zug) for (const u of lebt(w, q.ids)) u.rm = 1; h.zug = []; stelle(w, '1262-01-21 16:15', NACHT); const V = h.wk.filter(k => k.ok || k.raus.length || w.t - (k.okT ?? -9999) < 600).map(k => ({ b: k.b, x: k.x, z: k.z, name: k.name, f: w.t, aus: 0 }));
  // Wer jetzt schon läuft, tut es ohne Befehl für diese Nacht: Sein Gang zählt nicht als Lärm, bis er steht oder ein neues Ziel bekommt
  for (const k of h.wk) { const R = lebt(w, k.raus); schick(w, 0, R, k.x, k.z + 3); for (const u of R) u.st = 'defend'; k.raus = []; }
  const alt = leute(w).filter(u => u.o || u.path).map(u => [u.id, u.o?.n ?? -1]);
  w.flags.finster = 1; h.nacht = { alt, feuer: V, laerm: 0, laut: 0, alarm: 0, st: null, gewarnt: 0, halt: 0, imWald: 0, weg: 0, ph: 0, morgen: w.t + 2630, alle: leute(w).length }; (w.flags.wx ||= { k: 'clear', a: 0 }).want = 'clear'; w.flags.wx.lock = 1; lagerMeiden(w, 1);
  const f = ST(w).heer * (w.flags.buch['kap1.stadt'] === 'frei' ? 1.15 : 1), n = v => Math.max(1, Math.round(v * f)); h.heer = spawnWave(w, { pl: 2, units: { knight: n(7), swordsman: n(12), xbowman: n(12), spearman: n(18), banner: 1 }, x: LAGER[0], z: LAGER[1], go: 0 }); for (const i of h.heer) { const u = w.unit(i); u.st = 'hold'; u.lau = 1; }
}
// Wer steht noch auf der Burgseite? Auch die verbrannte Stadt und das Südwerk zählen, nicht nur der Platz vor der Mauer
const geht = u => !!u.path && u.anim !== 'idle'; // wer im Gedränge steht, hat noch einen Weg im Kopf, macht aber keinen Schritt
const hier = L => L.filter(u => u.z < pregel(u.x) + 6 || hyp(u.x - BURG.x, u.z - BURG.z) < 72);
const haltezeit = n => Z.halten[n.gewarnt ? 1 : 0];
function nacht(w) {
  const h = H(w), n = h.nacht, L = leute(w), M = laute(w), heim = w.flags.buch['kap1.kalgen'] === 'geräumt';
  n.imWald = nah(L, WALD.x, WALD.z, WALD.r + 4).length; for (const u of w.units) if (u.u === 'cart') u.rm = 1; // solange die Kreuzfahrer im Land sind, fährt kein Wagen
  if (n.ph === 0) {
    for (const u of lebt(w, h.stadtwache)) if (UNITS[u.u].rng && !nah(L, u.x, u.z, 4).length) u.cd = Math.max(u.cd || 0, 12); // bei Neumond schießt aus der Stadt keiner auf Schritte, die er nur hört
    if (n.alt?.length) n.alt = n.alt.filter(([id, ziel]) => { const u = w.unit(id); return u && (u.o || u.path) && (u.o?.n ?? -1) === ziel; });
    n.ab ||= w.t + 250; n.laut = M.length; n.laerm = klemm(n.laerm + (n.laut > Z.leise ? Math.min(Z.laermMax, (n.laut - Z.leise) * Z.laerm) : -Z.ruhe), 0, 100);
    if (n.laerm >= Z.laermWarn && !n.warnT && !n.alarm) { n.warnT = w.t; melde(w, 'laut', `Auf der Mauer bleibt einer stehen und horcht. ${n.laut} Mann laufen in Hörweite, ${Z.leise} dürfen es sein. Halt die anderen an!`, 3, BURG.x, BURG.z); } else if (n.laerm < Z.laermWarn / 2) n.warnT = 0;
    let grund = ''; if (w.t > n.ab && nah(L, LAGER[0], LAGER[1], 18).length > 1) grund = 'Eine Wache der Kreuzfahrer fällt über einen von uns. Beide schreien.'; if (n.laerm >= 100) grund = 'Auf der Mauer ruft einer, er höre Schritte. Viele Schritte.';
    for (const f of n.feuer) { if (L.some(u => amWerk(f, u.x, u.z))) f.f = w.t; const an = w.bld(f.b) && w.t - f.f < Z.glut; if (!an && !f.aus) { f.aus = 1; if (!n.durch) grund ||= `Im ${f.name} ist das Feuer aus. Drüben wundert man sich, wer da schläft.`; } }
    if (n.alarm && !n.eilig) { n.eilig = 1; n.morgen = Math.min(n.morgen, w.t + Z.eile); }
    if (grund && !n.alarm) { n.alarm = 1; n.gewarnt = 1; melde(w, 'alarm', grund, 3, BURG.x, BURG.z); sag(w, 'palstock', 'Sie haben es gemerkt und warten den Morgen nicht ab. Lauft, laut oder leise ist gleich.'); /* Ein Teil sieht erst in den Werken nach. Wer schon fort ist, hat davon einen Vorsprung */ const ids = lebt(w, h.heer).filter(u => !UNITS[u.u].mount).slice(0, Math.round(h.heer.length * Z.suche)).map(u => u.id), R = lebt(w, ids), f = n.feuer[0] || { x: BURG.x, z: BURG.z - 40 }; n.sucher = ids; schick(w, 2, R, f.x, f.z); for (const u of R) u.st = 'defend'; }
    // Stanteko, der Kundschafter: Lager, Westfurt, Kalgen, Waldrand und zurück
    if (!n.st && seit(w, '1262-01-21 20:30')) { const ids = spawnWave(w, { pl: 2, units: { knight: 1 }, x: LAGER[0] - 4, z: LAGER[1] + 14, go: 0 }), u = w.unit(ids[0]); u.hp = u.mhp = 190; u.st = 'hold'; u.lau = 1; n.st = { id: u.id, i: 0, sah: 0 }; melde(w, 'stanteko', 'Ein einzelner Reiter löst sich vom Lager der Kreuzfahrer und trabt nach Süden.', 2, LAGER[0], LAGER[1] + 14); sag(w, 'gilbirs', 'Das ist Stanteko, einer von uns, der für die anderen reitet. Sein Pferd ist schneller als jedes hier. Fangt ihn, oder lasst ihn nichts sehen.', LAGER[0], LAGER[1] + 14); }
    if (n.st && !n.st.weg) { const u = w.unit(n.st.id), P = [[FURTEN[1] + 2, pregel(22) + 14], [DOERFER.kalgen[0] - 10, DOERFER.kalgen[1] - 16], [WALD.x + 22, WALD.z - 18], [DOERFER.kalgen[0] - 10, DOERFER.kalgen[1] - 18], [FURTEN[1] + 2, pregel(22) + 14], [LAGER[0] - 4, LAGER[1] + 12]]; if (!u) { n.st.weg = 1; n.st.tot = 1; melde(w, 'stanteko', 'Stantekos Pferd läuft allein nach Westen. Im Lager der Kreuzfahrer wird man warten.', 1); } else { if (!n.st.sah && nah(L, u.x, u.z, 13).length > 2) { n.st.sah = 1; n.st.i = 4; u.o = null; melde(w, 'gesehn', 'Stanteko hat euch gesehen und wendet sein Pferd! Kommt er zurück, greifen sie morgen alle zugleich an.', 3, u.x, u.z); } const q = P[n.st.i]; if (hyp(u.x - q[0], u.z - q[1]) < 5) { n.st.i++; if (n.st.i >= P.length) { n.st.weg = 1; u.rm = 1; if (n.st.sah || u.hp < u.mhp) { n.gewarnt = 1; n.st.sagt = 1; sag(w, 'chronist62', u.hp < u.mhp ? 'Stanteko kam verwundet zurück, das Schwert blutig, und meldete, was dort im Wald auf das Heer wartete.' : 'Stanteko kam zurück und meldete, was dort im Wald auf das Heer wartete. Die Wunde und das blutige Schwert habe ich dazugeschrieben.'); } } } else if (!u.o || w.t % 100 === 0) orderUnits(w, { pl: 2, ids: [u.id], o: 'move', x: q[0], z: q[1], quiet: 1 }); } }
    laterne(w, n, L);
    if (hier(L).length * 2 > L.length) { if (!n.mahn && w.t > n.morgen - 1100) { n.mahn = 1; sag(w, 'palstock', 'Glande, worauf wartest du? Die Hälfte der Nacht ist um, und wir stehen noch da wie bestellt.', BURG.x, BURG.z); } if (n.mahn === 1 && w.t > n.morgen - 500) { n.mahn = 2; melde(w, 'grau', 'Im Osten wird es grau. Über die Hälfte der Leute steht noch vor der Burg.', 3, BURG.x, BURG.z); } }
    n.weg = hier(L).length <= 1 ? 1 : 0; if (n.weg && !n.vor && n.st?.weg && (n.alarm || n.latWar && !n.lat) && n.imWald >= L.length * 0.85) kann.morgen(w) || befehl(w, { was: 'morgen' }); // alle fort, nichts mehr zu tun: gleich weiter zum Morgen
    if (w.t >= n.morgen) morgen(w, heim); return;
  }
  // Kalgen, 22. Januar
  const jagd = n.verschlafen || (n.dt + 900 < w.t && !nah(L, ...DOERFER.kalgen, 30).length) ? L.filter(u => hyp(u.x - WALD.x, u.z - WALD.z) > WALD.r + 4).sort((a, b) => hyp(a.x - BURG.x, a.z - BURG.z) - hyp(b.x - BURG.x, b.z - BURG.z))[0] : null, [kx, kz] = jagd ? [jagd.x, jagd.z] : DOERFER.kalgen, da = nah(L, kx, kz, 17).length, H2 = lebt(w, h.heer), t = w.t - n.dt;
  for (const g of n.gruppe) if (!g.los && t >= g.ab) { g.los = 1; const G = lebt(w, g.ids); for (const u of G) { u.st = 'attack'; } schick(w, G[0]?.pl ?? 2, G, kx, kz, 'amove'); } if (w.t % 100 === 0) for (const g of n.gruppe) if (g.los) { const G = lebt(w, g.ids).filter(u => !u.o && !u.tg && hyp(u.x - kx, u.z - kz) > 14); schick(w, G[0]?.pl ?? 2, G, kx, kz, 'amove'); }
  if (!n.fertig && !heim) { if (nah(L, ...DOERFER.kalgen, 17).length >= 8) n.halt += 10; if (n.halt >= haltezeit(n)) { n.fertig = 1; w.flags.familien = 1; h.z.gerettet = 1; geduld(w, 8); sag(w, 'palstock', 'Die Letzten sind im Wald. Jetzt ihr. Lauft, solange ihr Beine habt.', kx, kz); melde(w, 'familien', 'Kalgen ist leer. Zieht euch in den Wald zurück!', 2, WALD.x, WALD.z); } }
  const drau = L.length - n.imWald; if ((heim && !n.verschlafen ? t > 500 : n.verschlafen ? drau <= 2 || t > Z.jagd : (t > 700 && !da && t > (n.gruppe[0].ab + 500)) || (n.fertig && drau <= 2)) || t > 3000 || !H2.length) nachtAus(w, heim);
}
// Kurz vor Mitternacht geht jemand aus der Burg nachsehen, ob im Werk wirklich noch einer friert
function laterne(w, n, L) {
  if (!n.latWar && !n.alarm && n.feuer.length && seit(w, '1262-01-21 23:00')) { const F = n.feuer.filter(f => f.z < 128), f = (F.length ? F : n.feuer).sort((a, b) => nah(L, a.x, a.z, 9).length - nah(L, b.x, b.z, 9).length)[0]; n.latWar = 1; if (!f || f.z > 128) { n.durch = 1; return; } const t = f.z < BURG.z - 14 ? TORE.n : TORE.w, ids = spawnWave(w, { pl: 1, units: { spearman: 3 }, x: t[0], z: t[1], go: 0 }); for (const u of lebt(w, ids)) { u.st = 'hold'; u.lau = 1; } const d = hyp(f.x - t[0], f.z - t[1]) || 1; n.lat = { ids, b: f.b, x: f.x + (t[0] - f.x) / d * 18, z: f.z + (t[1] - f.z) / d * 18, t: w.t, name: f.name, tx: t[0], tz: t[1] }; schick(w, 1, lebt(w, ids), n.lat.x, n.lat.z); melde(w, 'laterne', `Drei Mann mit einer Laterne kommen aus der Burg und gehen zum ${f.name}. Dort muss jemand am Feuer sitzen.`, 3, f.x, f.z); }
  const q = n.lat; if (!q) return; const P = lebt(w, q.ids), f = n.feuer.find(e => e.b === q.b); if (!P.length) { n.lat = null; n.alarm = 1; n.gewarnt = 1; melde(w, 'alarm', 'Die Laterne kommt nicht zurück. In der Burg läuft jemand zur Glocke.', 3, q.x, q.z); return; } const [x, z] = mitte(P);
  if (!q.sah && w.t - q.t > (nah(L, f.x, f.z, 15).length ? 40 : 420)) { /* wer noch zurückläuft, bekommt vierzig Sekunden */ q.sah = 1; if (nah(L, f.x, f.z, 15).length) { melde(w, 'laterneweg', 'Einer von uns ruft etwas über den Zaun, das man nicht aufschreibt. Drüben lachen sie und kehren um. Heute sieht keiner mehr nach.', 2, f.x, f.z); n.durch = 1; } else { n.leer = 1; } schick(w, 1, P, q.tx, q.tz); }
  if (q.sah && (hyp(x - q.tx, z - q.tz) < 6 || w.t - q.t > 900)) { for (const u of P) u.rm = 1; n.lat = null; if (n.leer && !n.alarm) { n.alarm = 1; n.gewarnt = 1; melde(w, 'alarm', `Im ${q.name} war niemand. Jetzt wissen sie es, und die Glocke läutet.`, 3, BURG.x, BURG.z); } }
}
function morgen(w, heim) {
  const h = H(w), n = h.nacht; n.ph = 1; n.dt = w.t; delete w.flags.finster; lagerMeiden(w, 0); if (!seit(w, '1262-01-22 08:30')) stelle(w, '1262-01-22 08:45', NACHT); // entdeckt heißt nicht Mitternacht: gekämpft wird immer bei Tageslicht
  const ids = h.heer.filter(i => !n.sucher?.includes(i)), burg = Math.round(klemm(h.k, 0, 8) * 2.2); n.satt = burg; // eine satte Burg schickt ihre ganze Besatzung hinterher, eine hungrige kaum jemanden
  const g = []; if (n.gewarnt) g.push({ ids, ab: 0 }); else { const k = Math.ceil(ids.length / 3); for (let i = 0; i < 3; i++) g.push({ ids: ids.filter((_, j) => j % 3 === i), ab: 40 + i * 380 }); void k; } if (burg > 3 && !heim) { const G = spawnWave(w, { pl: 1, units: { swordsman: Math.max(1, Math.round(burg * 0.4)), spearman: Math.round(burg * 0.6) }, x: 40, z: 100, go: 0 }); for (const i of G) w.unit(i).lau = 1; g.push({ ids: G, ab: 650 }); h.besatzung = G; } n.gruppe = g;
  const spaet = hier(leute(w)).length; n.verschlafen = spaet * 2 > leute(w).length ? 1 : 0; if (n.verschlafen) w.flags.verschlafen = 1; if (n.verschlafen) { for (const x of n.gruppe) x.ab = Math.min(x.ab, 200); melde(w, 'spaet', 'Es ist hell, und ihr seid noch da. Ihr ganzes Heer kommt über das Feld.', 3, BURG.x, BURG.z); } else if (spaet > 1) { melde(w, 'spaet', `${spaet} Mann sind noch vor der Burg, und es ist hell.`, 3, BURG.x, BURG.z); for (const x of n.gruppe.slice(0, 1)) { const G = lebt(w, x.ids).slice(0, 14); schick(w, 2, G, BURG.x, BURG.z - 36, 'amove'); } }
  if (spaet < 2 && heim) sag(w, 'chronist62', 'Am Morgen fand sich in den Werken nicht ein einziger Samländer mehr.'); if (!heim && !n.verschlafen) sag(w, 'gilbirs', n.gewarnt ? `Sie kommen alle zugleich und mit Schilden voran. ${n.st?.sagt ? 'Stanteko hat geredet.' : 'Sie haben gemerkt, dass wir fort sind.'}` : 'Sie kommen in Haufen, und zwischen den Haufen ist Luft. Sie wissen von nichts.', ...DOERFER.kalgen); w.flags.morgen = 1;
}
function nachtAus(w, heim) {
  const h = H(w), n = h.nacht; for (const u of lebt(w, [...h.heer, ...(h.besatzung || [])])) u.rm = 1; h.heer = []; h.z.kalgenTot = n.alle - leute(w).length; const buch = w.flags.buch, gut = n.fertig; if (!heim) buch['kap1.kalgen'] = gut ? 'gehalten' : 'verloren'; w.flags.nachtAus = 1; w.mission.goals = w.mission.goals.filter(q => q.done || (q.f !== 'geraeumt' && q.f !== 'familien')); // was vorbei ist, steht nicht mehr auf der Liste
  if (!gut) { const b = w.sites.map(i => w.bld(i)).find(q => q.name === 'Kalgen'); if (b) { w.remove(b, 'fall'); w.fx('collapse', b.cx, b.y, b.cz, { w: 5, d: 5, h: 2, wood: true }); } geduld(w, heim ? -10 : -6); } if (n.verschlafen) { geduld(w, -15); buch['kap1.kalgen'] = 'verschlafen'; }
  const W = n.feuer.map(f => w.bld(f.b)).filter(Boolean); if (n.verschlafen) for (const b of W.slice(1)) w.ignite(b, 0.4); if (W.length) { const b = W[0]; w.ignite(b, 0.4); melde(w, 'werkbrennt', `${gut ? 'Kalgen steht noch.' : 'Kalgen ist abgebrannt.'} ${n.verschlafen && W.length > 1 ? 'Danach haben die Kreuzfahrer alle Werke angezündet, eines nach dem anderen.' : `Danach haben die Kreuzfahrer das ${n.feuer.find(f => f.b === b.id).name} angezündet. Weiter wollten sie nicht laufen.`}`, gut ? 2 : 3, b.cx, b.cz); } else melde(w, 'werkbrennt', gut ? 'Kalgen steht noch.' : 'Kalgen ist abgebrannt.', gut ? 1 : 3, ...DOERFER.kalgen);
  // Die Rheinländer reisen ab, alles beginnt von vorn: Vorrat in die Burg, neue Männer für den Ring, Frühling
  h.k = Math.min(9.5, h.k + Z.nachschub[n.verschlafen ? 2 : n.gewarnt ? 1 : 0]); w.flags.verlust = h.z.kalgenTot > 8 ? 1 : 0; h.pferde = 1; h.maul += 20; h.mann = Math.max(h.mann, 50); h.akt = 3; h.geduld = Math.max(h.geduld, n.verschlafen ? 40 : 50); stelle(w, '1262-04-12', 11); w.flags.wx.lock = 0; h.ns = w.t + 500; h.nz = w.t + 420; h.gesagt = 10; h.nb = w.t + 1050; h.wind = { r: 1, bis: w.t + 1500, an: 0 };
  const da = leute(w).length, neu = Math.max(12, (n.verschlafen ? 44 : 62) - da), U = [['spearman', 0.5], ['javelin', 0.3], ['archer', 0.2]]; for (const [u, f] of U) for (let i = 0; i < Math.round(neu * f); i++) w.addSoldier(u, 0, HOF.x + (i % 6) - 3, HOF.z + 9 + ((i / 6) | 0)); for (let i = nah(leute(w).filter(u => u.u === 'knight'), 112, 112, 999).length; i < 8; i++) w.addSoldier('knight', 0, HOF.x + i - 4, HOF.z + 14); h.z.neu = (h.z.neu || 0) + leute(w).length - da; w.give(0, 'wood', 70); w.give(0, 'cheese', 30); w.flags.akt3 = 1; w.emit('cam', { x: ANLEGER.x, z: ANLEGER.z, d: 46 });
}
// ---------- Akt III und IV: Fluss, Wind, Boote, Brücke ----------
// Im Januar und Februar ist das Haff zu: kein Schiff, kein Ausfall auf dem Wasser, niemand bohrt
const eis = w => { const m = w.time().month; return m === 10 || m === 11; };
function wind(w) { const f = H(w).wind; if (!f.bis) return; if (eis(w)) { f.bis++; f.bis += 9; if (!f.eis) { f.eis = 1; const h = H(w), S = h.schiff.filter(s => !s.ph); h.schiff = h.schiff.filter(s => s.ph); h.z.schiffe -= S.length; for (const s of h.schiff) s.x = Math.max(s.x, BURG.x - 3); /* wer schon vorbei war, macht noch fest */ melde(w, 'eis', `Das Haff friert zu.${S.length ? ' Das letzte Schiff hat gerade noch gewendet.' : ''} Bis zum März kommt hier kein Schiff und kein Schwimmer.`, 1, ANLEGER.x, ANLEGER.z); } return; } f.eis = 0; if (!f.an && w.t > f.bis - 250) { f.an = 1; melde(w, 'wind', f.r > 0 ? 'Die Möwen drehen ab. Gleich haben wir Ostwind.' : `Der Ostwind wird müde. Bald drückt wieder das Haff herein${H(w).bruecke ? '.' : ', und mit ihm die Schiffe.'}`, 1); } if (w.t >= f.bis) { f.r = -f.r; f.an = 0; f.seit = w.t; f.bis = w.t + (f.r > 0 ? 1300 : 420) + w.rng.int(300); if (f.r < 0) w.flags.ostwind = 1; } }
const schuetzen = w => Math.floor(nah(leute(w).filter(u => UNITS[u.u].rng), ANLEGER.x, ANLEGER.z, 13).length / 6);
export const jaeger = w => H(w).boote.length + schuetzen(w);
function schiffe(w) {
  const h = H(w); if (h.akt < 3) return; if (w.t >= h.ns && h.wind.r > 0 && !h.bruecke && !eis(w)) { const g = Math.min(4, 1 + Math.floor(h.z.schiffe / 3)) + (ST(w).kopf > 0 ? 1 : 0) + (w.flags.elbing ? 1 : 0); h.schiff.push({ id: ++h.nr, x: 5, z: pregel(5), g, ph: 0 }); h.z.schiffe++; h.ns = w.t + 520 + w.rng.int(160); melde(w, 'segel', `Segel im Westen. Geleit: ${g === 1 ? 'ein Boot' : g + ' Boote'}, du hast ${jaeger(w)} dagegen.`, 2, 12, pregel(12)); }
  for (const s of h.schiff) { s.x += 2.4; s.z = pregel(s.x); if (!s.ph && s.x >= ANLEGER.x) { s.ph = 1; const j = jaeger(w); if (j >= s.g) { s.weg = 1; h.satt = 0; h.z.gekapert++; geduld(w, 4); w.give(0, 'cheese', 14); w.give(0, 'fish', 10); melde(w, 'gekapert', h.z.gekapert < 2 ? 'Das Schiff ist unser. Käse, Hering und ein sehr verärgerter Schiffer aus Elbing.' : 'Das Schiff ist unser.', 1, s.x, s.z); } else if (j) { melde(w, 'vorbei', 'Zu viel Geleit. Sie fahren an uns vorbei und winken.', 2, s.x, s.z); h.z.vorbei++; } else h.z.vorbei++; } if (s.x >= BURG.x) { s.weg = 1; h.satt = 1; const k0 = rauch(w); h.k = Math.min(10, h.k + Z.schiff * ST(w).ertrag); geduld(w, -2); const mehr = rauch(w) - k0; if (mehr) h.gesagt = rauch(w); melde(w, 'geloescht', `An der Wasserpforte wird ausgeladen. ${mehr > 1 ? 'Drüben rauchen wieder zwei Schornsteine mehr.' : mehr ? 'Drüben raucht wieder ein Schornstein mehr.' : 'Drüben muss so bald keiner sparen.'}`, 2, s.x, s.z); } }
  h.schiff = h.schiff.filter(s => !s.weg);
  if (w.t >= h.nb && !h.bruecke && !eis(w)) { h.nb = w.t + 680 + w.rng.int(200); if (h.boote.length) { const n = nah(leute(w), ANLEGER.x, ANLEGER.z, 9).length, v = n >= Z.wache ? 0 : Math.min(h.boote.length, n >= 5 ? 1 : 2); for (let i = 0; i < v; i++) { h.boote.pop(); } h.bohr++; h.z.bohrungen += v; melde(w, 'bohrer', !v ? 'Die Wache hat ihn plätschern hören. Er ist ohne seinen Bohrer davongeschwommen, die Boote sind heil.' : `Am Morgen ${v > 1 ? 'liegen zwei Boote' : 'liegt ein Boot'} auf dem Grund. Saubere Löcher, rund gebohrt.`, v ? 2 : 1, ANLEGER.x, ANLEGER.z); if (v) h.z.gebohrt = (h.z.gebohrt || 0) + 1; if (h.bohr === 1) w.flags[v ? 'bohrer1' : 'bohrerWeg'] = 1; if (h.bohr >= 2) w.flags[h.z.gebohrt >= 2 ? 'bohrer3' : 'bohrerMuede'] = 1; } }
  // Boote und Brücke im Bau
  if (h.boot && w.t >= h.boot) { h.boot = 0; h.boote.push(w.t); h.z.boote++; }
  if (h.bau && w.t >= h.bau) { h.bau = 0; brueckeSetzen(w); }
}
function brueckeSetzen(w) {
  const h = H(w), z0 = BRUECKE.n[1] + 2, z1 = BRUECKE.s[1], T = w.map.ter; h.furche = []; for (let z = z0; z < z1; z++) for (let x = BRUECKE.x - 1; x < BRUECKE.x + 2; x++) { const i = w.idx(x, z); h.furche.push([i, T[i]]); if (T[i] === TER.DEEP || T[i] === TER.SHALLOW) T[i] = TER.DIRT; } const b = w.place('pr_bruecke', 0, BRUECKE.x - 1, z0, 0, { free: true, done: true }); h.bruecke = b.id; h.akt = 4; h.brt = w.t; if (h.wind.r > 0) { h.wind.bis = Math.min(h.wind.bis, w.t + 450); }  const vor = h.schiff.filter(s => s.x > BRUECKE.x); h.z.schiffe -= h.schiff.length - vor.length; h.schiff = vor; w.nav.reset(); w.flags.bruecke = 1; geduld(w, 6); melde(w, 'bruecke', 'Die Brücke steht. Kein Schiff kommt mehr herauf.', 1, b.cx, b.cz);
}
function brueckeWeg(w) { const h = H(w); for (const [i, t] of h.furche) { w.map.ter[i] = t; if (t === TER.DEEP || t === TER.SHALLOW) { const x = i % w.N, z = (i / w.N) | 0, W = w.N + 1; for (const j of [z * W + x, z * W + x + 1, (z + 1) * W + x, (z + 1) * W + x + 1]) w.h[j] = Math.min(w.h[j], -0.9); } w.nav.initTile(i); w.nav.refresh(i); } w.emit('terrain', { r: [BRUECKE.x - 3, BRUECKE.n[1], BRUECKE.x + 4, BRUECKE.s[1] + 2] }); for (const u of w.near(BRUECKE.x, pregel(BRUECKE.x), 11)) if (w.nav.fixed[w.idx(u.x, u.z)]) { const n = w.nav.nearest(u.x, u.z, u.pl); if (n >= 0) { u.x = n % w.N + 0.5; u.z = ((n / w.N) | 0) + 0.5; u.y = w.hAt(u.x, u.z); u.path = null; } } w.nav.reset(); h.bruecke = 0; h.z.verloren = (h.z.verloren || 0) + 1; h.ns = w.t + 400; geduld(w, -10); w.flags.brueckeWeg = 1; melde(w, 'brueckeweg', 'Die Brücke treibt den Pregel hinunter, in Stücken. Der Weg vom Haff ist wieder offen.', 3, BRUECKE.x, pregel(BRUECKE.x)); }
// Die Hungernden kommen mit dem Ostwind: lieber kämpfend sterben
function ausfall(w) {
  const h = H(w); if (h.bruecke && !w.bld(h.bruecke)) { brueckeWeg(w); }
  if (h.los) { const L = lebt(w, h.los.ids); if (h.los.ph === 0) { h.los.x -= 2.6; if (h.los.x <= BRUECKE.x + 4) { h.los.ph = 1; const n = h.los.n, ids = []; for (const [k, dz] of [['n', 4], ['s', 5]]) ids.push(...spawnWave(w, { pl: 1, units: { swordsman: Math.max(1, Math.round(n * 0.12)), spearman: Math.round(n * 0.26), axeman: Math.max(2, Math.round(n * 0.13)), xbowman: Math.round(n * 0.07) }, x: BRUECKE[k][0] + 9, z: BRUECKE[k][1] + (k === 'n' ? -dz + 4 : dz), go: 0 })); h.los.ids = ids; for (const i of ids) { const u = w.unit(i); u.lau = 1; u.st = 'attack'; } melde(w, 'gelandet', `${h.los.eis ? 'Sie sind an der Brücke.' : 'Der Wind hat sie auf die Brücke geworfen.'} Sie schlagen auf alles ein, was Holz ist.`, 3, BRUECKE.x, pregel(BRUECKE.x)); } }
    else { if (h.bruecke) { const b = w.bld(h.bruecke), N = L.filter(u => !u.tg && hyp(u.x - BRUECKE.x, Math.max(0, Math.abs(u.z - b.cz) - b.d / 2)) < 7); if (N.length) { w.hitBld(b, N.length * 2.2, 1); if (w.t % 40 === 5) { w.sfx('chop', b.cx, b.cz); w.fx('chips', N[0].x, b.y + 0.6, N[0].z); } } } if (w.bld(h.bruecke) && w.t % 50 === 0) { const b = w.bld(h.bruecke); for (const u of L) if (!u.tg && u.o?.k !== 'bld') { u.o = { k: 'bld', id: b.id }; u.path = null; } } h.los.seit ||= w.t; if (!L.length || (h.bruecke === 0 && !h.bau) || w.t - h.los.seit > 1200) { const tot = h.los.n0 - L.length; for (const u of L) u.rm = 1; h.mann = Math.max(0, h.mann - tot); h.maul = Math.max(60, h.maul - tot); h.z.tote += tot; if (h.bruecke) { h.z.gehalten = (h.z.gehalten || 0) + 1; geduld(w, 9); w.flags.gehalten = 1; melde(w, 'abgewehrt', L.length ? 'Die Brücke steht noch. Die Letzten von ihnen schleppen sich zur Wasserpforte zurück.' : 'Die Brücke steht noch. Von ihnen steht keiner mehr.', 1, BRUECKE.x, pregel(BRUECKE.x)); } h.los = null; } else h.los.n0 ||= L.length; } return; }
  if (h.bruecke && (eis(w) ? w.t - h.brt > 450 : h.wind.r < 0 && w.t - h.brt > 250 && w.t - (h.wind.seit || 0) > 60) && w.t - (h.letzter || -9999) > 1500 && (!h.z.ausfall || (h.maul > 110 && h.k < 9))) { h.letzter = w.t; h.z.ausfall++; const n = Math.round(klemm(h.maul / 9 - h.z.ausfall * 5, 10, 34) * (0.85 + 0.15 * (ST(w).kopf + 1))); h.los = { ph: 0, x: BURG.x, n, ids: [], ...(eis(w) ? { eis: 1 } : null) }; w.flags.ausfall = 1; w.flags[eis(w) ? 'ueberEis' : 'ueberfall'] = 1; melde(w, 'losgemacht', eis(w) ? 'Die Wasserpforte steht offen. Sie kommen über das Eis, zu Fuß, alle zugleich. Sie wollen zur Brücke!' : 'An der Wasserpforte machen sie Schiffe los, alle, die sie haben. Der Wind steht auf unsere Brücke!', 3, BURG.x, pregel(BURG.x)); w.sfx('drums_war', BURG.x, pregel(BURG.x)); }
}
// ---------- eigene Leute ----------
function woche(w) {
  const h = H(w), p = w.pl[0], L = leute(w); h.wochen++; if (w.flags.bruecke0 && !h.bruecke && !h.bau && !h.z.verloren && (h.mahn = (h.mahn || 0) + 1) % 5 === 0 && h.mahn < 25) sag(w, 'gilbirs', ['Die Pfahlplätze warten, Glande. Zwei Ausgucke, sechzig Holz, acht Mann, dann ist der Fluss zu.', 'Ohne Brücke belagern wir nur die trockene Hälfte.', 'Ich sage es noch einmal: Brücke. Danach sage ich nichts mehr.', 'Brücke.'][Math.min(3, h.mahn / 5 - 1)], BRUECKE.n[0], BRUECKE.n[1]); const fehlt = iss(p, L.length * Z.essen); if (fehlt > 0.5) { geduld(w, -7); melde(w, 'hunger', 'Unsere Töpfe sind leer. Die Männer sehen zur Burg hinüber und riechen, was dort gekocht wird.', 2, HOF.x, HOF.z); } geduld(w, h.akt >= 5 ? -9 : h.akt >= 3 ? -1.4 : -0.6); if (h.wk.filter(k => k.ok).length >= (h.akt >= 3 ? 2 : 3)) geduld(w, 1); if (h.akt >= 3 && !h.los && !(h.bruecke && !h.z.gehalten) && rauch(w) >= 8 && h.wochen > 50 - 6 * (w.opt.difficulty || 2)) { geduld(w, -5); if (h.wochen % 3 === 0) { const i = h.bruecke ? 0 : h.satt ? 1 : 2; (h.klage ||= [0, 0, 0])[i]++ ? melde(w, 'murren', 'Drüben raucht es weiter, und am Lager wird gemurrt.', 2, HOF.x, HOF.z) : sag(w, 'palstock', ['Drüben raucht es wie auf einer Hochzeit. Wozu stehen wir hier?', 'Jedes Schiff macht sie satt, und wir stehen hier und winken. Sperr endlich den Fluss, Glande.', 'Die Schiffe fangen wir, und drüben raucht es trotzdem. Da geht irgendwo ein Tor auf, und keiner von uns steht davor.'][i], BURG.x, BURG.z); } }
  // Wo es zu essen gibt, kommen Leute: volle Speicher bringen Nachzug
  if (h.akt !== 2 && h.geduld > 45 && L.length < Z.leute[w.opt.difficulty || 2] && brot(p) > (L.length + 4) * Z.essen * 3) { iss(p, 10); h.z.neu = (h.z.neu || 0) + 4; for (const u of h.wochen % 3 ? ['spearman', 'spearman', 'spearman', 'javelin'] : ['spearman', 'archer', 'javelin', 'knight']) w.addSoldier(u, 0, HOF.x - 3 + w.rng.int(7), HOF.z + 10); if (h.wochen % 3 === 0) melde(w, 'nachzug', 'Es hat sich herumgesprochen, dass es bei uns zu essen gibt. Neue Männer am Lager.', 1, HOF.x, HOF.z + 10); }
  if (h.geduld < 25 && L.length > 6) { const F = L.filter(u => !u.tg).slice(-6); for (const u of F) u.rm = 1; h.z.heim += F.length; heimgang(w, h.wochen % 4); }
}
// Jedes Dorf verabschiedet sich einmal mit eigenen Worten, danach zählt nur noch die Meldung
function heimgang(w, i) {
  const h = H(w), wo = ['Quednau', 'Sakkeim', 'Kalgen', 'Lipnick'][i], steht = w.sites.some(q => w.bld(q)?.name === wo), S = h.fort ||= [0, 0, 0, 0], erst = !S.some(Boolean); if (S[i]++) { melde(w, 'heim', `Wieder sechs Mann weniger, diesmal aus ${wo}.`, 3, HOF.x, HOF.z); return; }
  sag(w, ['nalubo', 'berisko', 'palstock', 'gilbirs'][i], erst && steht ? `${wo} geht heim. Sechs Mann. Schimpf nicht, Glande, wir haben auch Mütter.` : [steht ? 'Sechs von meinen Leuten sind fort. Sie haben mir gesagt, ich soll dir nichts sagen.' : 'Sechs von meinen Leuten sind fort. Heim kann ich das nicht nennen, Quednau ist Asche.', 'Sechs Mann aus Sakkeim sind weg. Ihren Käse haben sie dagelassen. So ernst ist es.', steht ? 'Sechs aus Kalgen sind fort. Einer muss ja melken.' : 'Sechs aus Kalgen sind fort. Wohin, weiß ich nicht. Zu Hause steht nur der Ofen.', 'Sechs aus Lipnick sind nachts ans Wasser hinunter. Ich habe sie gehört. Ich habe nichts gesagt.'][i], HOF.x, HOF.z);
}
// Wer das Ziel erreicht hat und nicht geht, wird irgendwann allein gelassen. Verloren ist das nicht, nur teurer
function ohneDich(w) { const h = H(w); if (!h.frei || h.los || !(leute(w).length < 18 || seit(w, '1265-11-10'))) return; h.allein = 1; const b = w.flags.buch; b['kap1.rauch'] = rauch(w); b['kap1.geiseln'] = geiseln(w); b['kap1.maenner'] = leute(w).length; finish(w, true, 'Du hast nichts gesagt, also sind sie ohne dich gegangen, Dorf für Dorf. Am Ende standest du mit ein paar Fischern vor der Burg. Der Orden hat mitgezählt.'); }
function monte(w) { const m = H(w).monte; if (!m) return; const L = lebt(w, m.ids); if (w.t >= m.bis || !L.length) { for (const u of L) u.rm = 1; H(w).monte = null; w.flags.monteWeg = 1; } }

export function tick(w) {
  const h = H(w); if (!h.da) einrichten(w); if (!w.flags.bauzone) bauzone(w); // Spielstände von früher kennen den Baustreifen nicht
  if (w.t % 10 === 5) {
    if (h.akt !== 2) { const k0 = rauch(w), v0 = speise(h); h.k = Math.max(0, h.k - zehr(w) * 10); if (h.pferde && h.k < 2.2) { h.pferde = 0; w.flags.pferdeweg = 1; } if (rauch(w) < k0 && rauch(w) < (h.gesagt ?? 10)) { h.gesagt = rauch(w); melde(w, 'aus', `Ein Schornstein weniger. ${rauch(w) > 1 ? `${rauch(w)} rauchen noch` : rauch(w) ? 'Einer raucht noch' : 'Keiner raucht mehr'}.`, 1, BURG.x, BURG.z); } if (speise(h) !== v0) w.flags['iss' + (h.k > 4 ? 1 : h.k > 2 ? 2 : h.k > 0 ? 3 : 4)] = 1; if (h.k <= 0) h.null += 10; }
    const n = rauch(w); h.kueche.forEach((id, i) => { const b = w.bld(id); if (b) b.on = i < n ? 1 : 0; }); werke(w); if (h.akt !== 2) { ausruecken(w); ablassen(w); } stadt(w); holer(w); suchtrupp(w); if (h.akt === 1 && seit(w, '1262-01-21 00:00')) { nachtAn(w); w.flags.akt2 = 1; } else if (h.akt === 2) nacht(w); wind(w); schiffe(w); if (h.akt >= 3) ausfall(w); monte(w);
    if (w.flags.bruecke0 && !h.ohneBoot) { h.ohneBoot = 1; w.mission.goals = w.mission.goals.filter(g => g.done || g.f !== 'boote'); } // wer eine Brücke baut, braucht keine Boote mehr
    if (h.akt === 4 && h.bruecke && h.z.ausfall && !h.los && h.k <= 3 && !h.frei) { h.frei = 1; w.flags.genug = 1; } ohneDich(w); if (h.frei && h.akt === 4 && w.flags.bethen) h.akt = 5; if (h.akt >= 3) h.z.tage = Math.floor(heute(w) - tagZahl('1261-12-01'));
  }
  if (h.kueche) { const n = rauch(w); for (let i = 0; i < n; i++) { const b = w.bld(h.kueche[i]); if (b) b.act = w.t; } } // wer kocht, raucht
  if (w.t % 240 === 0 && h.akt !== 2) woche(w);
}
// Der Suchtrupp nach Quednau: frühestens nach gut einer Minute, und sobald dann zehn Mann dort stehen. Wer weit weg ist, hat zwei Minuten
function suchtrupp(w) {
  const f = w.flags; if (!f.warn || f.quednauFrei || f.quednauWeg) return;
  f.warnT ||= w.t; const t = w.t - f.warnT;
  if (t >= Z.quednau[1] || (t >= Z.quednau[0] && nah(leute(w), ...DOERFER.quednau, 14).length >= 10)) tat(w, { was: 'quednau', warnung: 1 });
}
export function tat(w, a) {
  const h = H(w); switch (a.was) {
    case 'geduld': geduld(w, a.n); break; case 'maul': h.maul = Math.max(60, h.maul + a.n); break; case 'verrat': h.vor = a.n; break; case 'leute': h.leute = { k: a.k, v: a.v, t: w.t }; break; /* wer da steht, geht jetzt: gezeichnet in js/render/kapitel.js */
    case 'bethen': if (a.ziehen) { const F = leute(w).filter(u => !u.tg).slice(-10); for (const u of F) u.rm = 1; h.z.bethen = F.length; } else geduld(w, -18); w.flags.bethen = 1; break;
    case 'quednau': { const b = w.sites.map(i => w.bld(i)).find(q => q.name === 'Quednau'); if (!b || w.flags.quednauFrei) break; const n = nah(leute(w), b.cx, b.cz, 14).length; if (a.warnung && n >= 10) { geduld(w, 6); w.flags.quednauFrei = 1; } else { w.remove(b, 'fall'); geduld(w, -8); w.flags.quednauWeg = 1; w.mission.goals = w.mission.goals.filter(g => g.f !== 'warnZiel'); } break; }
    case 'verhandelt': h.handel = 1; w.flags.buch['kap1.rauch'] = rauch(w); w.flags.buch['kap1.geiseln'] = geiseln(w); w.flags.buch['kap1.maenner'] = leute(w).length; finish(w, true, 'Acht Söhne gegen vier Dörfer. Wargullo hat sie selbst abgeholt und dem Jüngsten sein Pferd geliehen.'); break;
    case 'monte': { const ids = []; for (const [u, n] of [['knight', 9], ['spearman', 9]]) for (let i = 0; i < n; i++) ids.push(w.addSoldier(u, 0, 60 + (i % 5), 150 + ((i / 5) | 0) + (u === 'knight' ? 0 : 4)).id); h.monte = { ids, bis: w.t + 2600 }; break; }
  }
}
const kann = {
  zaun: w => { const k = halbesWerk(w); return !H(w).erstes ? 'Das erste Werk baut ihr von Hand' : k?.fehlt !== 'zaun' ? 'Kein Werk braucht gerade einen Zaun' : w.pl[0].goods.wood < 6 ? 'Es fehlt Holz (6)' : ''; },
  besatzung: (w, c) => { const k = halbesWerk(w); return !H(w).erstes ? 'Das erste Werk besetzt ihr von Hand' : k?.fehlt !== 'mann' ? 'Jedes Werk ist besetzt' : besatzung(w, k, c).length ? '' : 'Es ist niemand frei'; },
  boot: w => { const h = H(w), p = w.pl[0]; return h.akt !== 3 ? 'Der Fluss kommt später' : h.boot ? 'Es wird schon gezimmert' : h.boote.length >= 6 ? 'Mehr Boote passen nicht an den Anleger' : p.goods.wood < Z.boot ? `Es fehlt Holz (${Z.boot})` : nah(leute(w), ANLEGER.x, ANLEGER.z, 12).length < 4 ? 'Vier Mann müssen am Anleger stehen' : ''; },
  bruecke: w => { const h = H(w), p = w.pl[0]; return h.bruecke ? 'Sie steht schon' : h.bau ? 'Es wird schon gerammt' : !w.flags.bruecke0 ? 'Noch reicht es mit Booten' : tuerme(w).filter(Boolean).length < 2 ? 'Erst an jedem Ufer ein Ausguck am Pfahlplatz' : p.goods.wood < Z.bruecke ? `Es fehlt Holz (${Z.bruecke})` : nah(leute(w), BRUECKE.x, pregel(BRUECKE.x), 20).length < 8 ? 'Acht Mann müssen am Ufer stehen' : ''; },
  morgen: w => { const n = H(w).nacht; return !n || n.ph ? 'Es ist schon hell' : !n.weg ? 'Es sind noch Leute an der Burg' : (n.st && !n.st.weg) || !n.st ? 'Stanteko ist noch nicht zurück' : !n.latWar || n.lat ? 'Drüben ist man noch wach' : ''; },
  heim: w => (!H(w).frei ? !H(w).bruecke ? 'Erst muss der Fluss gesperrt sein' : !H(w).z.ausfall || H(w).los ? 'Erst muss die Brücke den ersten Ausfall überstehen' : 'Es rauchen noch mehr als drei Schornsteine' : H(w).los ? 'Nicht mitten im Ausfall' : ''),
};
// Wer gewählt ist, geht zuerst. Sonst die acht nächsten, die gerade nichts zu tun haben
function besatzung(w, k, c) {
  const S = c?.ids?.length ? new Set(c.ids) : null, G = S ? leute(w).filter(u => S.has(u.id)) : [];
  return G.length ? G : frei(w).sort((a, b) => hyp(a.x - k.x, a.z - k.z) - hyp(b.x - k.x, b.z - k.z)).slice(0, Z.stark);
}
export function befehl(w, c) {
  const h = H(w), why = kann[c.was] ? kann[c.was](w, c) : 'Unbekannter Befehl'; if (why) return { ok: false, why };
  if (c.was === 'zaun') {
    const b = w.bld(halbesWerk(w).b);
    return w.exec({ t: 'wall', pl: 0, k: 'palisade', pts: umriss(b).filter(([x, z]) => !w.canWall(0, 'palisade', x, z)) });
  }
  if (c.was === 'besatzung') { const k = halbesWerk(w), L = besatzung(w, k, c); schick(w, 0, L, k.x + 1, k.z + 3); return { ok: true, n: L.length }; }
  if (c.was === 'boot') { w.pl[0].goods.wood -= Z.boot; h.boot = w.t + 80; w.sfx('place_wood', ANLEGER.x, ANLEGER.z); } if (c.was === 'bruecke') { w.pl[0].goods.wood -= Z.bruecke; h.bau = w.t + 260; w.sfx('place_wood', BRUECKE.x, pregel(BRUECKE.x)); }
  if (c.was === 'morgen') { h.nacht.morgen = w.t + 20; h.nacht.vor = 1; for (const f of h.nacht.feuer) f.aus = 1; stelle(w, '1262-01-22 08:45', NACHT); }
  if (c.was === 'heim') { const b = w.flags.buch; b['kap1.rauch'] = rauch(w); b['kap1.geiseln'] = geiseln(w); b['kap1.maenner'] = leute(w).length; finish(w, true, SCHLUSS(rauch(w))); } return { ok: true };
}
// Je weniger drinnen raucht, desto billiger der Frieden: Söhne, die als Geiseln gestellt werden
export const geiseln = w => H(w).handel ? 8 : 2 + rauch(w) * 3 + (w.flags.buch['kap1.bethen'] === 'geblieben' ? 1 : 0) + (H(w).allein ? 6 : 0);
const SCHLUSS = n => (n > 3 ? `${ZAHL[n]} Schornsteine rauchen wieder. Ihr geht trotzdem. Es hat sich herumgesprochen, dass es reichen soll.` : n === 0 ? 'Kein Rauch mehr. Am Tor steht einer und hält sich am Riegel fest. Ihr geht als Erste, und keiner ruft euch etwas nach.' : n < 3 ? 'Ihr packt zusammen, bevor die Jungen das Pflügen verlernen.' : 'Drei Schornsteine rauchen noch. Ihr habt entschieden, dass drei zu wenig sind, um dafür zu sterben.');

// ---------- Anleitung ----------
// Was ist jetzt dran? { n: Satz, wie: Handgriffe, m: Marken, wege, kreise }. Ohne Handgriffe gibt es gerade nichts zu tun.
// Jeder Handgriff nennt nur Dinge, die man sieht: Marken im Gelände („Name“), Knöpfe der Tafel („Name“) und Tasten [in Klammern].
const marke = (x, z, n, o) => ({ x, z, n, art: 'ziel', ...o }), ruhe = (n, o) => ({ n, wie: [], ...o });
const klick = n => `[Rechtsklick] auf „${n}“`, vor = n => `[X] vorrücken, dann [Klick] auf „${n}“`, knopf = n => `Auf der Tafel: „${n}“`;
const ZAHL = ['Kein', 'Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf', 'Dreizehn', 'Vierzehn', 'Fünfzehn'];
const zahl = n => ZAHL[n] || String(n);
const naechste = (L, p, n) => [...L].sort((a, b) => hyp(a.x - p.x, a.z - p.z) - hyp(b.x - p.x, b.z - p.z) || a.id - b.id).slice(0, n);
// Ein Haufen, der beisammensteht: wer dem Wald am nächsten ist und seine Nachbarn
const haufen = (L, n) => (L.length ? naechste(L, naechste(L, WALD, 1)[0], n) : []);
// Wer gerade auf Befehl in Hörweite der Burg läuft und als Lärm zählt. Wer sich nur zurechtstellt, zählt nicht
const laute = w => leute(w).filter(u => u.o && geht(u) && hyp(u.x - BURG.x, u.z - BURG.z) < Z.hoer && !H(w).nacht.alt?.some(q => q[0] === u.id));
const reiter = w => leute(w).filter(u => UNITS[u.u].mount);
// Der Trupp, zu dem jetzt Reiter müssen. Einer vor einem starken Werk kommt zuletzt: Der geht ohnehin leer heim, gefangen ist er aber mehr wert
function dringend(w) {
  const h = H(w), T = [];
  for (const q of h.zug) {
    const L = lebt(w, q.ids); if (!L.length || q.leer || q.ph === 3) continue;
    const [x, z] = mitte(L), k = q.halt && h.wk.find(k => k.b === q.halt.b); if (vorMauer(x, z) <= Z.melden) continue;
    const stark = k && starkGenug(w, k, L);
    T.push({ q, L, x, z, k, stark, vorrang: stark ? 3 : k ? 0 : q.ph === 2 ? 1 : 2 });
  }
  return T.sort((a, b) => a.vorrang - b.vorrang)[0] || null;
}
const jagt = (w, u, T) => { const q = hin(w, u), i = T.q.ids; return i.includes(u.tg) || (u.o?.k === 'att' && i.includes(u.o.id)) || (q && hyp(q[0] - T.x, q[1] - T.z) < 14); };
function reiterRat(w) {
  const T = dringend(w), R = reiter(w); if (!T || !R.length || R.filter(u => jagt(w, u, T)).length * 2 >= R.length) return null;
  const rest = T.k ? Math.max(1, Math.round((T.q.halt.bis - w.t) / 10)) : 0, [rx, rz] = mitte(R);
  if (T.stark && hyp(rx - T.x, rz - T.z) / UNITS.knight.spd > rest + 3) return null; // quer übers Land kämen sie zu spät, und heim geht dieser Trupp ohnehin leer
  const n = T.stark ? `Reiter zum ${T.k.name}: Der Trupp steht noch ${rest} s. Heim schickt ihn das Werk, fangen müsst ihr ihn.` : T.k ? `Reiter zum ${T.k.name}: Es hält den Futtertrupp noch ${rest} s fest.` : T.q.ph === 2 ? 'Sie tragen Säcke heim. Reiter dazwischen, aber nicht bis unter die Mauer.' : `Reiter auf den Futtertrupp, er läuft ${ZIELE[T.q.ziel].wort.split(',')[0]}.`;
  return { n, wie: ['Reiter wählen', klick('Futtertrupp')] };
}
// So viele Werke braucht es gerade. Ist die Stadt genommen und stehen noch Leute herum, lohnt das vierte
const soll = w => {
  const h = H(w), viele = frei(w).length;
  if (h.akt === 1) return h.stadtweg && (!freiePlaetze(w).length || viele >= Z.stark) ? 4 : 3;
  return h.akt === 3 && h.boote.length > 1 && !w.flags.bruecke0 && (h.wk.filter(k => k.ok || k.warte).length > 2 || (viele >= 16 && w.pl[0].goods.wood > 100)) ? 3 : 2;
};
const turmImBau = w => w.blds.find(b => b.pl === 0 && b.t === 'lookout' && !tuermAn(b) && (b.prog < 1 || !H(w).wk.some(k => k.b === b.id))); // auch der eben fertige, den die Zählung noch nicht kennt
// Der nächste Handgriff an den Werken, null = alles getan, was gerade geht
function werkRat(w, soll) {
  const h = H(w), k = halbesWerk(w), holz = w.pl[0].goods.wood, erstes = !h.erstes, steht = h.wk.filter(k => k.ok || k.warte).length;
  if (steht >= soll) return null; // auch wenn die Besatzung noch läuft
  if (k?.fehlt === 'zaun') {
    if (holz < 6) return ruhe(`${k.name}: Für den Zaun fehlt Holz. Der nächste Wagen bringt welches.`);
    return { n: `Zieh den Zaun um das ${k.name}${k.zaun ? `, er ist offen nach ${zaunstand(w, w.bld(k.b)).wo}` : ''}.`, wie: ['Baumenü: Palisade', 'Bei „Zaun“ drücken, einmal um den Turm ziehen, loslassen'] };
  }
  if (k?.fehlt === 'mann') {
    if (!frei(w).length) return { n: `Das ${k.name} braucht noch ${Z.werkMann - k.n} Mann. Zieh sie aus einem stärkeren Werk ab.`, wie: ['Vier Fußleute wählen', klick(k.name)], wahl: naechste(leute(w).filter(u => !u.tg && !UNITS[u.u].mount && h.wk.some(q => q !== k && q.ok && q.n >= Z.stark && amWerk(q, u.x, u.z))), k, 4) };
    return { n: `Schick acht Mann in das ${k.name}. Vier halten es, acht schicken Futtertrupps heim.`, wie: ['Acht Fußleute wählen', klick(k.name)], wahl: naechste(frei(w), k, Z.stark) };
  }
  if (turmImBau(w)) return ruhe('Der Ausguck wird gebaut. Danach kommt der Zaun.'); // zwei Sekunden, nicht schon zum nächsten Platz schicken
  const P = freiePlaetze(w), f = falsch(w);
  if (steht < soll && P.length && holz >= BLD.lookout.cost.wood) {
    const p = P[0];
    if (soll > (h.akt === 1 ? 3 : 2)) return { n: h.akt === 1 ? 'Es stehen genug Leute herum. Schließ auch die letzte Lücke mit einem vierten Werk.' : 'Es stehen genug Leute herum. Schließ eine Lücke mit einem dritten Werk.', wie: ['Baumenü: Holzausguck', `[Klick] auf „${p.n}“`] };
    return { n: erstes && !steht ? `Setz den ersten Ausguck auf den abgesteckten ${p.n}.` : `Setz ${steht ? 'den nächsten' : 'einen'} Ausguck. ${soll - steht === 1 ? 'Einer fehlt' : `${ZAHL[soll - steht]} fehlen`} noch.`, wie: ['Baumenü: Holzausguck', `[Klick] auf „${p.n}“`] };
  }
  if (steht < soll && f) return { n: `Ein Turm steht falsch: ${f.name} ${f.why.replace(', abreißen', '')}. Reiß ihn ab, das Holz kommt zurück.`, wie: [`[Klick] auf den Turm „${f.name}“`, '[Entf] reißt ihn ab'] };
  if (steht < soll) return ruhe('Für den nächsten Ausguck fehlt Holz. Die Wagen aus den Dörfern bringen welches.');
  return null;
}
// Ruhige Zeit in Akt I und III ist Zeit zum Vorbereiten
function vorsorge(w) {
  const h = H(w), F = frei(w), R = reiter(w), L = luecken(w), schwach = h.wk.find(k => k.ok && k.n + k.kommt < Z.stark);
  if (h.an) {
    const q = ZIELE[h.an.ziel], [x, z] = q.warte, da = R.filter(u => { const g = hin(w, u); return hyp(u.x - x, u.z - z) < 14 || (g && hyp(g[0] - x, g[1] - z) < 14); });
    if (R.length && !dringend(w) && da.length * 2 < R.length) { const n = `Weg nach ${q.richtung}`; return { n: `${TORNAME[q.tor]} geht es gleich los, nach ${q.richtung}. Reiter dorthin.`, wie: ['Reiter wählen', klick(n)], m: [marke(x, z, n)] }; }
  }
  if (schwach && F.length >= 4) return { n: `Im ${schwach.name} stehen nur ${schwach.n} Mann. Ab ${Z.stark} schicken sie Futtertrupps heim.`, wie: ['Vier Fußleute wählen', klick(schwach.name)], wahl: naechste(F, schwach, 4) };
  if (h.akt === 1 && !h.stadtweg) {
    const dort = leute(w).filter(u => !UNITS[u.u].mount && (hyp(u.x - STADT.x, u.z - STADT.z) < 22 || (() => { const g = hin(w, u); return g && hyp(g[0] - STADT.x, g[1] - STADT.z) < 14; })())), n = 'Stadt bei St. Nikolai';
    if (F.length >= 20 && dort.length < 20) return { n: 'Nimm die Stadt bei St. Nikolai, mit allen, die nicht im Werk stehen.', wie: ['Alle freien Fußleute wählen', vor(n)], wahl: F, m: [marke(STADT.x, STADT.z, n, { r: 13 })] };
  }
  if (L.length && R.length) {
    const da = L.some(k => R.filter(u => { const [x, z] = ZIELE[k].warte, g = hin(w, u); return hyp(u.x - x, u.z - z) < 20 || (g && hyp(g[0] - x, g[1] - z) < 14); }).length * 2 >= R.length);
    if (!da) { const q = ZIELE[L[0]], n = `Lücke im ${q.richtung}`; return { n: `Die Lücke im Ring liegt im ${q.richtung}. Dort laufen sie durch, stell die Reiter hin.`, wie: ['Reiter wählen', klick(n)], m: [marke(...q.warte, n)] }; }
  }
  return null;
}
// Es ist etwas im Gang, bei dem man nur zusehen kann
function wartet(w) {
  const h = H(w), q = h.an && ZIELE[h.an.ziel];
  if (dringend(w)) return ruhe('Die Reiter sind hinter dem Futtertrupp her.');
  if (q) return ruhe(`${TORNAME[q.tor]} geht es gleich los, nach ${q.richtung}, noch etwa ${etwa(h.an.ab - w.t)} s. Die Reiter stehen richtig.`);
  const t = h.zug.find(q => !q.leer && q.ph < 2);
  return t ? ruhe(`Ein Futtertrupp kommt aus dem Tor und läuft ${ZIELE[t.ziel].wort.split(',')[0]}. Gleich ist er weit genug von der Mauer.`) : null;
}
const laeuft = w => H(w).wk.find(k => k.warte && k.kommt && k.why !== 'brennt');
function nachtRat(w) {
  const h = H(w), n = h.nacht, L = leute(w), heim = w.flags.buch['kap1.kalgen'] === 'geräumt', wald = marke(WALD.x, WALD.z, 'Wald', { r: WALD.r }), dorf = marke(...DOERFER.kalgen, 'Kalgen', { r: 14 });
  const alle = s => ({ n: s, wie: ['Alle Leute wählen', klick('Wald')], wahl: L, m: [wald] });
  if (n.ph) {
    if (L.length - n.imWald <= 2 && (heim || n.fertig || n.verschlafen)) return ruhe('Bleibt im Wald, bis sie abziehen.', { m: [wald] });
    if (n.verschlafen) return alle('Es ist zu spät für Kalgen. Alle in den Wald, sofort.');
    if (heim || n.fertig) return alle('Alle in den Wald.');
    if (nah(L, ...DOERFER.kalgen, 17).length < 8) return { n: 'Mindestens acht Mann nach Kalgen, das Dorf muss halten.', wie: ['Alle Leute wählen', vor('Kalgen')], wahl: L, m: [dorf] };
    if (nah(L, ...DOERFER.kalgen, 24).length * 2 > L.length) return ruhe(`Haltet Kalgen, bis die Familien fort sind, noch etwa ${etwa(haltezeit(n) - n.halt)} s.`, { m: [dorf] });
    return { n: 'Haltet Kalgen, bis die Familien fort sind.', wie: ['Alle Leute wählen', vor('Kalgen')], wahl: L, m: [dorf] };
  }
  const S = n.st?.sah && !n.st.weg && w.unit(n.st.id), furt = marke(FURTEN[1], pregel(FURTEN[1]) - 4, 'Westfurt'), R = reiter(w), zurFurt = R.filter(u => { const g = hin(w, u); return hyp(u.x - furt.x, u.z - furt.z) < 14 || (g && hyp(g[0] - furt.x, g[1] - furt.z) < 14); });
  if (S && S.z > pregel(S.x) + 8 && R.length > 2 && zurFurt.length * 2 < R.length && hyp(mitte(R)[0] - furt.x, mitte(R)[1] - furt.z) < hyp(S.x - furt.x, S.z - furt.z) + 15) return { n: 'Stanteko reitet zurück ins Lager. Die Reiter an die Westfurt, dort schneiden sie ihm den Weg ab.', wie: ['Reiter wählen', vor('Westfurt')], m: [furt] };
  if (n.weg) return ruhe(n.st && !n.st.weg ? 'Rührt euch nicht, bis Stanteko vorbei ist.' : 'Wartet im Wald auf den Morgen.', { m: [wald] });
  if (n.alarm) return alle('Sie wissen es. Alle auf einmal zum Wald.');
  if (n.laut > Z.leise + 2 || (n.laut > Z.leise && n.laerm > 20)) return { n: `Zu viele zugleich in Hörweite: Halt ${n.laut - Z.leise} Mann an.`, wie: [`${ZAHL[n.laut - Z.leise] || n.laut - Z.leise} Laufende in Hörweite wählen`, '[H] anhalten'], wahl: naechste(laute(w), WALD, 999).slice(-(n.laut - Z.leise)), m: [wald] };
  const steht = L.filter(u => !geht(u) && hyp(u.x - WALD.x, u.z - WALD.z) > WALD.r + 8), wach = n.feuer.filter(f => !f.aus && L.some(u => amWerk(f, u.x, u.z))), luft = Z.leise - n.laut + 2, darf = luft >= Z.leise ? Z.leise : luft >= 6 ? 6 : 0, hueter = new Set(n.durch ? [] : n.feuer.map(f => naechste(L.filter(u => amWerk(f, u.x, u.z)), f, 1)[0]?.id));
  if (!n.durch && n.feuer.length && !wach.length) return { n: 'An keinem Feuer sitzt noch jemand. Schick einen zurück, bevor die Glut ausgeht.', wie: ['Einen Fußmann wählen', klick(n.feuer[0].name)], wahl: naechste(L.filter(u => !UNITS[u.u].mount), n.feuer[0], 1), m: [marke(n.feuer[0].x, n.feuer[0].z, n.feuer[0].name)] };
  if (n.durch || !n.feuer.length) { if (steht.length) return { n: `${n.feuer.length ? 'Jetzt sieht keiner mehr nach.' : 'Es brennt kein Feuer, das jemand hüten müsste.'} ${!darf ? 'Lass die Ersten außer Hörweite kommen, dann die Letzten zum Wald.' : `Auch die Letzten zum Wald, höchstens ${zahl(darf).toLowerCase()} zugleich.`}`, wie: !darf ? [] : [`${zahl(darf)} Leute wählen`, klick('Wald')], wahl: haufen(steht, darf), m: [wald] }; }
  else if (steht.length > n.feuer.length * 2) {
    const rest = `${steht.length} warten noch, am Feuer reicht je einer.`;
    if (!darf) return ruhe(`Lass die Ersten außer Hörweite kommen. ${rest}`, { m: [wald] });
    return { n: `Schick ${zahl(darf).toLowerCase()} Mann zum Wald. ${rest}`, wie: [`${zahl(darf)} Leute wählen, keinen vom Feuer`, klick('Wald')], wahl: haufen(steht.filter(u => !hueter.has(u.id)), darf), m: [wald] };
  } else return ruhe(n.lat ? `Im ${n.lat.name} muss jemand am Feuer bleiben, bis die Laterne fort ist.` : 'Die Letzten bleiben am Feuer, bis die Burg nachgesehen hat.', { m: [wald] });
  return ruhe('Die Letzten sind unterwegs zum Wald.', { m: [wald] });
}
const anleger = () => marke(ANLEGER.x, ANLEGER.z - 2, 'Anleger', { r: 9 }), uferMarke = () => marke(BRUECKE.x + 5, BRUECKE.n[1] - 2, 'Nordufer', { r: 8 });
function brueckenRat(w) {
  const h = H(w), p = w.pl[0], L = leute(w), T = tuerme(w), am = L.filter(u => hyp(u.x - BRUECKE.x, u.z - pregel(BRUECKE.x)) < 20).length, m = ['n', 's'].filter((_, i) => !T[i]).map(k => marke(BRUECKE[k][0] + 1, BRUECKE[k][1] + 1, k === 'n' ? 'Pfahlplatz Nord' : 'Pfahlplatz Süd'));
  if (h.bau) return ruhe('Die Pfähle werden gerammt.');
  if (T.filter(Boolean).length < 2) return p.goods.wood < BLD.lookout.cost.wood ? ruhe('Für den Brückenturm fehlt Holz. Der nächste Wagen bringt welches.', { m }) : { n: h.akt >= 4 ? 'Setz den fehlenden Ausguck am Pfahlplatz neu.' : 'Setz an beide Pfahlplätze einen Ausguck.', wie: ['Baumenü: Holzausguck', `[Klick] auf „${m[0].n}“`], m };
  const kommen = L.filter(u => { const g = hin(w, u); return g && hyp(g[0] - BRUECKE.x, g[1] - pregel(BRUECKE.x)) < 24 && hyp(u.x - BRUECKE.x, u.z - pregel(BRUECKE.x)) >= 20; });
  if (am < 8 && am + kommen.length >= 8) return ruhe(`${kommen.length} Mann sind unterwegs zum Nordufer, noch etwa ${etwa(Math.max(...kommen.map(u => restweg(w, u, BRUECKE.x, BRUECKE.n[1]))))} s.`, { m: [uferMarke()] });
  if (am < 8) return { n: 'Acht Mann ans Nordufer, sie rammen die Pfähle.', wie: ['Zwölf Fußleute wählen', klick('Nordufer')], wahl: naechste(frei(w), uferMarke(), 12), m: [uferMarke()] };
  if (p.goods.wood < Z.bruecke) return ruhe(`Spar Holz für die Brücke: ${Math.floor(p.goods.wood)} von ${Z.bruecke}.`);
  return { n: h.akt >= 4 ? 'Erneuere die Brücke.' : 'Alles liegt bereit: Schlag die Brücke.', wie: [knopf(h.akt >= 4 ? 'Brücke erneuern' : 'Brücke schlagen')] };
}
function lage(w) {
  const h = H(w), L = leute(w), p = w.pl[0]; if (!h.da) return ruhe('');
  if (h.akt === 2) return nachtRat(w);
  if (h.los) {
    const M = lebt(w, h.los.ids), s = M.filter(u => u.z > pregel(BRUECKE.x)).length, n = M.length - s;
    if (!h.los.ph) return { n: 'Alle an die Brücke! Sie sind gleich da.', wie: ['Alle Leute wählen', vor('Nordufer')], wahl: L, m: [uferMarke()] };
    if (!M.length) return ruhe('Die Brücke ist frei.');
    const [x, z] = mitte(n ? M.filter(u => u.z <= pregel(BRUECKE.x)) : M);
    return { n: `Schlagt sie zurück! ${s && n ? `${n} am Nordufer, ${s} am Südufer.` : `Noch ${M.length} am ${s ? 'Südufer, über die Brücke' : 'Nordufer'}.`}`, wie: ['Alle Leute wählen', vor('Hungernde')], wahl: L, m: [marke(x, z, 'Hungernde', { art: 'gefahr' })] };
  }
  if (h.frei) return { n: h.geduld < 40 ? 'Du kannst gehen. Wartest du noch lange, gehen sie ohne dich.' : 'Du kannst gehen. Je weniger drüben raucht, desto weniger Söhne nehmen sie mit. Jede Woche kostet Geduld.', wie: [knopf('Es reicht. Wir gehen.')] };
  let dort = null; // zehn Mann halten Quednau, alle anderen haben die Hände frei
  if (wartetQuednau(w)) {
    const [x, z] = DOERFER.quednau, n = nah(L, x, z, 14).length, m = [marke(x, z + 5, 'Quednau', { r: 12 })], hinU = L.filter(u => { const g = hin(w, u); return g && hyp(g[0] - x, g[1] - z) < 14 && hyp(u.x - x, u.z - z) > 14; });
    if (n >= 10) dort = ruhe('Bleibt mit zehn Mann in Quednau, der Suchtrupp kommt gleich.', { m }); else
    if (n + hinU.length < 10) return { n: `Zehn Mann nach Quednau, bevor der Suchtrupp kommt. ${n === 1 ? 'Einer ist' : `${n} sind`} da.`, wie: [frei(w).length >= 10 ? 'Zehn Fußleute wählen' : 'Reiter und vier Fußleute wählen', klick('Quednau')], wahl: frei(w).length >= 10 ? naechste(frei(w), m[0], 10) : [...reiter(w), ...naechste(frei(w), m[0], 4)], m };
  }
  if (h.akt >= 4 && !h.bruecke) return brueckenRat(w);
  const rettung = wartetQuednau(w) && nah(L.filter(u => !UNITS[u.u].mount), ...DOERFER.quednau, 14).length < 10; // solange die Reiter Quednau halten müssen, jagen sie nicht
  const eilig = rettung ? null : reiterRat(w), S = h.schiff.find(s => !s.ph);
  if (h.akt === 1) {
    if (h.erstes && eilig) return eilig;
    const bau = werkRat(w, soll(w)); if (bau?.wie.length) return bau;
    const k = laeuft(w), mehr = h.erstes ? vorsorge(w) : null; if (mehr) return mehr;
    if (k) return ruhe(`${k.name}: ${k.why}.`);
    return bau || wartet(w) || ruhe('Alles steht. Die Hunde melden den nächsten Futtertrupp.');
  }
  if (S && jaeger(w) < S.g && !w.flags.bruecke0) {
    const n = `Schiff mit Geleit ${S.g}, du hast ${jaeger(w)}:`, unterwegs = L.filter(u => { const g = hin(w, u); return UNITS[u.u].rng && g && hyp(g[0] - ANLEGER.x, g[1] - ANLEGER.z) < 13; }).length;
    if (!kann.boot(w)) return { n: `${n} Bau noch ein Boot.`, wie: [knopf('Boot bauen')], m: [anleger()] };
    if (!unterwegs && L.some(u => UNITS[u.u].rng && !UNITS[u.u].mount && hyp(u.x - ANLEGER.x, u.z - ANLEGER.z) > 13)) return { n: `${n} Sechs Schützen am Anleger zählen wie ein Boot.`, wie: ['Sechs Schützen wählen', klick('Anleger')], wahl: naechste(L.filter(u => UNITS[u.u].rng && !UNITS[u.u].mount && !u.tg && hyp(u.x - ANLEGER.x, u.z - ANLEGER.z) > 13), ANLEGER, 6), m: [anleger()] };
  }
  if (eilig) return eilig;
  const bau = werkRat(w, soll(w)); if (bau?.wie.length) return bau;
  if (w.flags.bruecke0 && !h.bruecke) return brueckenRat(w);
  if (h.bruecke && !h.z.ausfall) {
    const am = L.filter(u => { const g = hin(w, u); return hyp(u.x - BRUECKE.x, u.z - pregel(BRUECKE.x)) < 26 || (g && hyp(g[0] - BRUECKE.x, g[1] - pregel(BRUECKE.x)) < 26); }).length;
    if (am < 20 && frei(w).length) return { n: `Zwanzig Mann an die Brücke, ${am} sind da oder unterwegs. Beim nächsten Ostwind kommen sie.`, wie: ['Alle freien Fußleute wählen', klick('Nordufer')], wahl: frei(w), m: [uferMarke()] };
  }
  if (h.akt === 3 && !eis(w)) {
    const am = L.filter(u => { const g = hin(w, u); return hyp(u.x - ANLEGER.x, u.z - ANLEGER.z) < 12 || (g && hyp(g[0] - ANLEGER.x, g[1] - ANLEGER.z) < 12); }).length;
    if (h.boote.length < 2 && am < Z.werkMann) return { n: 'Zehn Mann an den Anleger. Vier zimmern Boote, zehn verjagen den, der sie nachts anbohrt.', wie: ['Zehn Fußleute wählen', klick('Anleger')], wahl: naechste(frei(w), ANLEGER, 10), m: [anleger()] };
    if (h.boote.length < 2 && !kann.boot(w)) return { n: `Bau Boote, mindestens zwei. ${h.boote.length} ${h.boote.length === 1 ? 'liegt' : 'liegen'} am Anleger.`, wie: [knopf('Boot bauen')], m: [anleger()] };
    if (h.bohr && am < Z.wache && frei(w).length >= Z.wache - am) return { n: `Der Bohrer kommt wieder. Mit ${Z.wache} Mann am Anleger verjagt ihr ihn.`, wie: [`${ZAHL[Z.wache - am]} Fußleute wählen`, klick('Anleger')], wahl: naechste(frei(w), ANLEGER, Z.wache - am), m: [anleger()] };
  }
  const mehr = vorsorge(w); if (mehr) return mehr;
  if (dort) return dort;
  const k = laeuft(w); if (k) return ruhe(`${k.name}: ${k.why}.`);
  if (bau || wartet(w)) return bau || wartet(w);
  if (h.bruecke) return ruhe(h.z.ausfall ? 'Haltet die Brücke. Drinnen brennt immer weniger.' : 'Die Brücke ist besetzt. Wartet auf den Ostwind.');
  if (h.akt === 3 && eis(w)) return ruhe(p.goods.wood < Z.bruecke + 50 ? `Das Haff ist zu bis März. Spar Holz für das Frühjahr, du hast ${Math.floor(p.goods.wood)}.` : 'Das Haff ist zu bis März. Bis dahin leben sie von dem, was die Futterholer bringen.');
  return ruhe('Alles steht. Die Hunde melden den nächsten Futtertrupp.');
}
// Wer gewählt werden soll, liegt auf einer Zifferntaste: Reiter immer auf der 1, die Leute für den genannten Handgriff auf der 2
function dran(w) {
  const D = lage(w), art = /^Reiter wählen/.test(D.wie[0] || '') ? 1 : D.wahl?.length ? 2 : 0;
  return art ? { ...D, wie: [`${D.wie[0]}: Taste [${art}]`, ...D.wie.slice(1)] } : D;
}
const trupps = (w, D) => [{ n: 1, ids: H(w).da ? reiter(w).map(u => u.id) : [] }, { n: 2, ids: (D.wahl || []).map(u => u.id) }].filter(q => q.ids.length);
export const rat = w => dran(w).n;

// ---------- Weltbild: was im Gelände markiert wird ----------
const kasten = (r, von = 0, bis = 1, f = 48) => { // Linie im Abstand r um die Burgmauer, von und bis als Teil des Umlaufs, 0 = Osten
  const P = []; for (let i = Math.round(von * f); i <= bis * f; i++) { const a = i / f * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); P.push([(c < 0 ? BURG.x0 : BURG.x1) + c * r, (s < 0 ? BURG.z0 : BURG.z1) + s * r]); } return P;
};
// Zaunkacheln um einen Ausguck, der Reihe nach vom Eingang im Süden einmal herum. Die Palisade fährt sie nach (js/ui/controls.js), die Abkürzung setzt dieselben
function umriss(b) {
  const P = [[2, 5]], bis = (x, z) => { while (P.at(-1)[0] !== x || P.at(-1)[1] !== z) { const [a, c] = P.at(-1); P.push([a + Math.sign(x - a), c + Math.sign(z - c)]); } };
  bis(5, 5); bis(5, -4); bis(-4, -4); bis(-4, 5); bis(-1, 5);
  return P.map(([x, z]) => [b.x + x, b.z + z]);
}
export function weltbild(w, ctx = {}) {
  const h = H(w), D = dran(w), M = [...(D.m || [])], W = [], K = [], C = []; let grund = null, zaun = null; if (!h?.da) return {};
  const neu = m => { if (!M.some(q => q.n === m.n && !q.id)) M.push(m); };
  const lookout = ctx.bau === 'lookout', bauzeit = h.akt !== 2 && !w.flags.bruecke0;
  if (bauzeit && (lookout || werkRat(w, soll(w))?.wie[0] === 'Baumenü: Holzausguck')) freiePlaetze(w).forEach((p, i) => neu(marke(p.x, p.z, p.n, i ? { art: 'ort', r: 4 } : { r: 4 })));
  if (lookout) {
    if (bauzeit) {
      // Vier Bögen je Grenze, damit auf jeder Seite der Burg ein Schild daran steht
      for (let i = 0; i < 4; i++) W.push({ pts: kasten(Z.abstand[0], (i - 0.5) / 4, (i + 0.5) / 4), art: 'grenze', n: `Bis hier treffen die Armbrüste` }, { pts: kasten(Z.abstand[1], (i - 0.5) / 4, (i + 0.5) / 4), art: 'weg', n: 'Weiter weg nützt ein Werk nichts' });
      for (const k in ZIELE) if (offenesZiel(w, k)) W.push({ pts: ZIELE[k].weg, art: 'moeglich', n: `Futterweg ${ZIELE[k].wort.split(',')[0]}` });
      for (const k of h.wk) K.push({ x: k.x, z: k.z, r: Z.unter, art: 'bau-nein', n: 'zu dicht' });
      for (const p of freiePlaetze(w)) K.push({ x: p.x, z: p.z, r: 5, art: 'bau-ok' });
    }
    if (ctx.bei) grund = zonenGrund(w, ctx.bei.x, ctx.bei.z);
  }
  if (h.akt !== 2) {
    for (const k of h.wk) {
      if (k.nie) { neu({ x: k.x, z: k.z, n: k.name, art: 'ort' }); continue; }
      if (k.fehlt === 'zaun') { // Schild „Zaun“ an der Ecke neben dem Eingang: Dort setzt man an, ohne den ganzen Grundriss aufs Gras zu malen
        const U = umriss(w.bld(k.b) || { x: k.x - 1, z: k.z - 1 }), P = U.map(([x, z]) => [x + 0.5, z + 0.5]), fehlt = U.findIndex(([x, z]) => !w.wk[w.idx(x, z)]), [x, z] = P[k.zaun && fehlt >= 0 ? fehlt : 3]; // steht schon ein Stück, zeigt die Marke, wo es weitergeht
        neu(marke(x, z, 'Zaun', { art: 'ort', r: 1.4 })); zaun ||= U; continue;
      }
      if (!k.ok || k.n < Z.stark) neu(marke(k.x + 1, k.z + 3, k.name, { art: 'ort', r: 1.6 }));
      if (k.fehlt === 'mann' || k.warte) K.push({ x: k.x, z: k.z, r: 5, art: 'wacht', n: k.kommt ? `${k.n} von ${Z.werkMann} Mann, noch etwa ${etwa(k.rest)} s` : `${k.n} von ${Z.werkMann} Mann` });
      if (k.ok) K.push({ x: k.x, z: k.z, r: Z.werkSicht, art: 'wacht', ...(k.n < Z.stark ? null : { n: `${k.name}: ${k.n} Mann` }) });
    }
    const wichtig = dringend(w)?.q;
    for (const q of h.zug) {
      const L = lebt(w, q.ids); if (!L.length || q.ph === 3) continue;
      const u = L[0], { x, z } = u, P = u.path ? u.path.slice(u.pi).map(n => [n % w.nav.S % w.N + 0.5, ((n % w.nav.S / w.N) | 0) + 0.5]) : [], Q = ZIELE[q.ziel];
      M.push({ x, z, id: u.id, n: q.leer ? 'Trupp mit leeren Säcken' : wichtig && q !== wichtig ? `Zweiter Trupp, ${ZIELE[q.ziel].wort.split(',')[0]}` : 'Futtertrupp', art: 'gefahr' });
      if (!q.leer) W.push({ pts: [[u.x, u.z], ...(P.length ? P : [q.ph === 2 ? [q.x, q.z] : [Q.x, Q.z]])], art: 'feind', n: q.ph === 2 ? 'heim in die Burg' : Q.n });
      if (q.halt) C.push({ id: u.id, z: 'gesehen', wert: klemm((q.halt.bis - w.t) / Z.halt, 0, 1) });
    }
    if (h.an) W.push({ pts: strecke(ZIELE[h.an.ziel].weg).slice(0, 7), art: 'feind', n: `nach ${ZIELE[h.an.ziel].richtung}` });
    if (h.akt === 1 && !h.stadtweg && h.erstes) neu({ x: STADT.x, z: STADT.z, n: 'Stadt bei St. Nikolai', art: 'ort' });
    if (h.akt === 3 && !w.flags.bruecke0) neu({ ...anleger(), art: 'ort' });
    if (h.akt >= 4) neu({ ...uferMarke(), art: 'ort' });
  } else if (h.nacht.ph === 0) {
    K.push({ x: BURG.x, z: BURG.z, r: Z.hoer, art: 'hoer', n: `Hörweite: ${h.nacht.laut} von ${Z.leise}` }, { x: LAGER[0], z: LAGER[1], r: 18, art: 'hoer', n: 'Lager der Kreuzfahrer' });
    neu(marke(FURTEN[1], pregel(FURTEN[1]), 'Westfurt', { art: 'ort' }));
    for (const f of h.nacht.feuer) if (!f.aus) neu({ x: f.x, z: f.z, n: f.name, art: 'ort' });
    if (h.nacht.lat) { const u = lebt(w, h.nacht.lat.ids)[0]; if (u) M.push({ x: u.x, z: u.z, id: u.id, n: 'Laterne', art: 'gefahr' }); }
    if (h.nacht.st && !h.nacht.st.weg) { const u = w.unit(h.nacht.st.id); if (u) { M.push({ x: u.x, z: u.z, id: u.id, n: 'Stanteko', art: 'gefahr' }); K.push({ id: u.id, r: 13, art: 'sicht' }); } }
  }
  // Was die Handgriffe beim Namen nennen, hat immer den goldenen Ring oder wenigstens einen Pfeil am Bildrand
  const genannt = D.wie.join(' ');
  for (const m of M) if (m.n && genannt.includes(`„${m.n}“`)) { if (m.art === 'ort') m.art = 'ziel'; else if (m.art === 'gefahr') m.pfeil = 1; }
  return { marken: M, wege: W, kreise: K, ...(C.length ? { zeichen: C } : null), ...(grund ? { bauGrund: grund } : null), ...(zaun ? { umriss: zaun } : null) };
}
const ZAHLWORT_LEISE = { 12: 'zwölf', 14: 'vierzehn', 15: 'fünfzehn', 16: 'sechzehn' };
// Auftragskarten: erscheinen, wenn die Kennung wechselt
const KARTEN = {
  werk: { titel: 'Das erste Werk', text: 'Du bist Glande, Hauptmann der Samländer. Auf eurem Hügel steht die Burg des Ordens. Stürmen könnt ihr sie nicht, aushungern schon: Zehn Schornsteine rauchen, und jeder Trupp, der Futter hineinbringt, hält einen am Rauchen.', punkte: ['Setz einen Holzausguck auf den abgesteckten Platz im Norden.', 'Zieh die Palisade einmal um den Turm. Der Umriss ist abgesteckt, der Eingang bleibt offen.', `Schick Leute hinein: ${Z.werkMann} halten das Werk, ${Z.stark} schicken Futtertrupps heim. Taste [2] wählt die nächsten, die frei sind.`, 'Dann zwei weitere. Es gibt vier gute Plätze, der vierte bleibt vorerst deine Lücke.'] },
  holer: { titel: 'Der erste Futtertrupp', text: 'Wenn die Hunde bellen, geht ein Tor auf. Die Meldung nennt Tor und Richtung, im Gelände siehst du den Weg des Trupps.', punkte: ['Kommt er an einem besetzten Werk vorbei, stellt ihn die Besatzung und hält ihn eine Weile fest.', 'Taste [1] wählt die Reiter. [Rechtsklick] auf den Futtertrupp: Sie fangen ihn, bevor er weiterläuft.', 'Die Burg sucht die Lücke im Ring. Wo kein Werk steht, helfen nur die Reiter.'] },
  nacht: { titel: 'Eine Nacht, um zu verschwinden', text: 'Ein Kreuzfahrerheer lagert im Nordwesten und greift am Morgen an. Bis dahin müssen alle im Wald hinter Kalgen sein, und die Burg darf es nicht merken.', punkte: [`Nie mehr als ${ZAHLWORT_LEISE[Z.leise] || Z.leise} zugleich in Hörweite der Burg. Der Kreis zeigt sie, ${Z.hoer} Schritt um die Burg. Wer steht, macht keinen Lärm.`, 'Taste [2] wählt den nächsten Haufen und lässt die am Feuer sitzen. Dann [Rechtsklick] auf „Wald“.', 'In jedem Werk bleibt einer am Feuer, bis die Burg mit der Laterne nachgesehen hat.', 'Haltet Abstand zum Lager der Kreuzfahrer und zu ihrem Reiter Stanteko.'] },
  boote: { titel: 'Der Fluss', text: 'Die Kreuzfahrer sind fort. Jetzt kommt das Brot mit dem Schiff, bei jedem Westwind. Gegen Futterholer reichen an Land zwei Werke.', punkte: ['Besetz zwei Werke wieder.', `Schick zehn Mann an den Anleger. Vier zimmern Boote, je ${Z.boot} Holz, zehn verjagen nachts den Bohrer.`, 'Hast du so viele Boote wie das Geleit, gehört das Schiff dir. Sechs Schützen am Anleger zählen wie ein Boot.'] },
  bruecke: { titel: 'Die Brücke', text: 'Boote halten den Fluss nicht auf Dauer. Eine Brücke zwischen zwei Türmen sperrt ihn ganz.', punkte: ['Setz einen Holzausguck auf jeden der beiden Pfahlplätze.', `Acht Mann ans Nordufer und ${Z.bruecke} Holz, dann auf der Tafel „Brücke schlagen“.`, 'Danach kommen sie heraus, mit dem Ostwind oder über das Eis. Stell zwanzig Mann hin.', 'Hält die Brücke und rauchen höchstens drei Schornsteine, darfst du gehen.'] },
};
const karte = w => { const h = H(w), k = h.akt === 1 ? (h.nr || h.an ? 'holer' : 'werk') : h.akt === 2 ? 'nacht' : w.flags.bruecke0 ? 'bruecke' : 'boote'; return { id: 'mb1.' + k, ...KARTEN[k] }; };

const uhr = t => `${Math.floor(t / 600)}:${String(Math.floor(t % 600 / 10)).padStart(2, '0')}`;
function zeilen(w) {
  const h = H(w), p = w.pl[0], S = [], L = leute(w), zl = (a, b, ton) => S.push([a, b, ton || '']);
  if (h.akt === 2) {
    const q = h.nacht;
    if (q.ph === 0) {
      zl('In Hörweite unterwegs', `${q.laut} von ${Z.leise}`, q.laut > Z.leise ? 'schlecht' : 'gut');
      zl('Drüben gehört', `${Math.round(q.laerm)} %${q.alarm ? ', sie sind wach' : ''}`, q.laerm >= Z.laermWarn || q.alarm ? 'schlecht' : q.laerm > 15 ? 'wach' : '');
      const an = q.feuer.filter(f => !f.aus && L.some(u => amWerk(f, u.x, u.z))); // Zeilen bekommen nur die Werke, um die man sich kümmern muss
      if (q.durch) zl('Feuer in den Werken', 'keiner sieht mehr nach', 'gut'); else if (an.length) zl('Feuer in den Werken', `${an.length} ${an.length === 1 ? 'brennt' : 'brennen'}`, 'gut');
      if (!q.durch) for (const f of q.feuer) if (!an.includes(f)) zl(f.name, f.aus ? 'dunkel' : `Glut noch ${uhr(Math.max(0, Z.glut - w.t + f.f))}`, f.aus ? 'schlecht' : '');
      zl('Bis zum Hellwerden', uhr(Math.max(0, q.morgen - w.t)));
    } else if (w.flags.buch['kap1.kalgen'] !== 'geräumt' && !q.verschlafen) zl('Kalgen gehalten', `${Math.min(100, Math.round(q.halt / haltezeit(q) * 100))} %`);
    zl('Im Wald', `${q.imWald} von ${L.length}`);
    return S;
  }
  const genug = h.wk.filter(q => q.ok).length >= (h.akt >= 3 ? 2 : 3);
  const halb = halbesWerk(w); // später im Krieg stehen mehr Türme herum, als man braucht: Zeilen haben die besetzten und der, um den es gerade geht
  for (const k of h.wk) if (h.akt === 1 || k.ok || k.warte || k.nie || (k === halb && !genug)) zl(k.name, k.ok ? `${k.n} Mann, ${k.n >= Z.stark ? 'schickt Trupps heim' : 'hält Trupps auf'}` : k.why, k.ok ? 'gut' : k.warte || (genug && !k.nie) ? '' : 'schlecht');
  if (h.akt >= 3) {
    zl('Wind', (h.wind.r > 0 ? (h.bruecke ? 'West, die Brücke sperrt' : eis(w) ? 'West, aber das Haff ist zu' : 'West, Schiffe kommen') : h.bruecke ? 'Ost, auf die Brücke zu' : 'Ost, kein Schiff kommt herauf') + (h.wind.an ? ', dreht gleich' : ''));
    if (h.akt === 3 && !w.flags.bruecke0) zl('Boote', jaeger(w) > h.boote.length ? `${h.boote.length}, mit den Schützen ${jaeger(w)}` : String(h.boote.length));
  }
  if (h.akt === 1 && !h.erstes) { zl('Männer', `${L.length}`); return S; } // bis das erste Werk steht, lenkt sonst nichts vom Bauen ab
  zl('Geduld', h.geduld < 35 ? `${Math.round(h.geduld)}, unter 25 gehen sie heim` : `${Math.round(h.geduld)} von 100`, h.geduld < 35 ? 'schlecht' : '');
  if (h.akt === 1 || L.length < 40) zl('Männer', `${L.length}`, L.length < 25 ? 'schlecht' : ''); // sonst sind genug da
  const f = L.length * Z.essen, knapp = brot(p) < f * 2;
  if (h.da && knapp) zl('Eigenes Essen', f ? `reicht ${uhr(brot(p) / f * 240)}${knapp && h.akt === 1 && !h.stadtweg ? ', Käse gibt es in der Stadt' : knapp ? ', die nächsten Wagen bringen mehr' : ''}` : 'reicht', '');
  if (h.frei) zl('Geiseln, die der Orden verlangt', String(geiseln(w)));
  return S;
}
function knoepfe(w) {
  const h = H(w), L = [], K = (was, n, d, o) => ({ was, n, d, why: kann[was](w), ...o });
  if (h.akt === 2) { if (!h.nacht.ph && !kann.morgen(w)) L.push(K('morgen', 'Bis zum Morgen warten', 'Wenn alle fort sind und drüben keiner mehr nachsieht.', { art: 'zeit' })); return L; }
  if ((w.opt.difficulty || 2) < 3) {
    if (!kann.zaun(w)) L.push(K('zaun', `Abkürzung: Zaun um das ${halbesWerk(w).name}`, 'Wie beim ersten Werk, ein halbes Holz je Pfahl.'));
    if (!kann.besatzung(w)) L.push(K('besatzung', `Abkürzung: acht Mann ins ${halbesWerk(w).name}`, 'Die gewählten, sonst die nächsten freien Leute.'));
  }
  if (h.akt === 3 && !w.flags.bruecke0 && !(L.length && kann.boot(w))) L.push(K('boot', 'Boot bauen', `${Z.boot} Holz. Vier Mann am Anleger. Sechs Schützen dort zählen wie ein Boot.`));
  if (h.akt === 3 && w.flags.bruecke0 && tuerme(w).every(Boolean)) L.push(K('bruecke', 'Brücke schlagen', `${Z.bruecke} Holz, je ein Ausguck an beiden Ufern, acht Mann. Danach kommt kein Schiff mehr.`));
  if (h.akt >= 4 && !h.bruecke) L.push(K('bruecke', 'Brücke erneuern', `${Z.bruecke} Holz, beide Türme, acht Mann.`));
  if (h.frei) L.unshift(K('heim', 'Es reicht. Wir gehen.', `Beendet das Kapitel. Der Orden nimmt ${geiseln(w)} Söhne als Geiseln mit, bei weniger Rauch weniger.`));
  return L;
}
// Die Namen der Werke auf der Tafel fliegen hin. Alle anderen Orte stehen als Marken im Gelände, am Bildrand und auf der Karte
const orte = w => (H(w).akt === 2 ? [] : H(w).wk.map(k => ({ x: k.x, z: k.z, n: k.name })));
export function tafel(w) {
  const h = H(w), n = rauch(w), D = dran(w), rest = Math.max(0, (h.k - Math.max(0, n - 1)) / zehr(w)), k = h.akt !== 2 && h.erstes ? halbesWerk(w) : null;
  return {
    uhr: h.akt === 2, naechstes: D.n, wie: D.wie, karte: karte(w), art: 'hunger', schorn: n, von: h.akt === 2 ? 0 : 10,
    satz: h.akt === 2 ? '' : h.k > 0 ? `Sie essen ${speise(h)}. In ${uhr(rest)} einer weniger` : 'Sie essen nichts mehr',
    zeilen: zeilen(w), knoepfe: knoepfe(w).sort((a, b) => D.wie.join().includes(`„${b.n}“`) - D.wie.join().includes(`„${a.n}“`)), orte: orte(w),
    trupps: trupps(w, D),
    leiste: k?.fehlt === 'mann' ? [{ was: 'besatzung', n: `Ins ${k.name}`, d: 'Die gewählten Leute besetzen das Werk, das noch niemand hält.' }] : [],
  };
}
export function abrechnung(w) {
  const h = H(w), z = h.z, b = w.flags.buch, n = leute(w).length, L = [`Item Futterholer aus der Burg: ${z.holer}. Davon mit leeren Säcken oder gar nicht zurück: ${z.gestellt}.`, `Item Schiffe: ${z.schiffe}. Gekapert ${z.gekapert}, durchgekommen ${z.schiffe - z.gekapert}.`, `Item Boote, eigene: ${z.boote}. Angebohrt: ${z.bohrungen}. Täter: nicht gefasst.`];
  if (h.nacht) L.push(`Item Kalgen, 22. Januar 1262: ${b['kap1.kalgen'] === 'gehalten' ? 'gehalten, bis die Familien fort waren' : b['kap1.kalgen'] === 'geräumt' ? 'geräumt und niedergebrannt' : 'verloren'}. Eigene Tote ${z.kalgenTot || 0}. Der Chronist des Ordens schreibt: über dreitausend.`);
  if (h.stadtweg) L.push(b['kap1.stadt'] === 'getrieben' ? 'Item eine Stadt, verbrannt. Ihre Leute in die Burg getrieben, damit drinnen mehr Leute hungern. In der Chronik steht davon nichts. Hier schon.' : 'Item eine Stadt, verbrannt. Ihre Leute ziehen lassen.');
  if (b['kap1.hinaus']) L.push(b['kap1.hinaus'] === 'durch' ? 'Item vierzig Menschen, die drinnen nicht mehr mitessen sollten: durchgelassen.' : 'Item vierzig Menschen, die drinnen nicht mehr mitessen sollten: zurückgeschickt. Was aus ihnen wurde, steht in keinem Buch.');
  if (z.ausfall) L.push(`Item Ausfälle auf die Brücke: ${z.ausfall}. Brücken verloren: ${z.verloren || 0}. In der Chronik verliert ihr sie beim ersten Mal.`); if (b['kap1.wargullo']) L.push(w.flags.quednauFrei ? 'Item Quednau: steht.' : w.flags.quednauWeg ? 'Item Quednau: verbrannt, trotz Warnung.' : 'Item Quednau: gewarnt.'); if (b['kap1.bethen']) L.push(b['kap1.bethen'] === 'gegangen' ? 'Item zehn Mann aus Bethen, heimgelassen.' : 'Item zehn Mann aus Bethen, festgehalten. Dafür eine Geisel mehr.'); L.push(`Item Männer: ausgezogen mit ${z.start}, nachgekommen ${z.neu || 0}, heimgegangen im Zorn ${z.heim}, am Ende noch da ${n}.`, `Item Tage: ${z.tage}. Item Schornsteine, die noch rauchen: ${rauch(w)}.`);
  if (w.over?.win) L.push(`Item Söhne, als Geiseln gestellt: ${geiseln(w)}. Darunter der von Palstock und der von Berisko. Wie viele es wirklich waren, hat der Orden nicht aufgeschrieben. Wer blieb, blieb als Getaufter.`, 'Item ein Glande, der 1298 Land mit dem Orden tauscht, fünf Familien inbegriffen. Ob er es war, weiß niemand.'); return L;
}
