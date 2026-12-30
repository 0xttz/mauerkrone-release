// Kapitel 2: Die Glocke ist die Uhr. Nach jedem Läuten schauen die Wachen zur Burg, dann läuft man. Bleibt ein Läuten aus, geht eine Wache nachsehen.
// Zustand in w.flags.g, reines JSON. Spieler 0 Besatzung, 1 die Belagerer. Gerechnet wird alle 5 Takte.
// Gangart je Figur: u.leis = 1 schleicht, ohne Weg liegt sie, sonst läuft sie. u.licht = 1 trägt die Laterne einer Streife.
// Was die Oberfläche zeichnet (weltbild) und was die Regel rechnet, kommt aus derselben Funktion: sichtweite().
import { orderUnits, face } from './army.js';
import { verbandVon } from './verband.js';
import { litterIds, quietSpeed, marchSpeed } from './litters.js';
export { litterIds };
import { finish } from './mission.js';
import { stelle, abschnitt, heute, tagZahl } from './preussen-kalender.js';
import { hyp } from './unit.js';
import { TER } from '../data/terrain.js';
import { BURG2, TOR2, GLOCKE, WERKE2, WEG2, STREIFEN, VERSTECKE, SAMMEL, SCHUETZENPLATZ, KESSEL } from '../data/preussen/karten-kap2.js';

const STUFE = [null, { sicht: 12, arg: 0.8, los: 1, zahl: 6, hatz: [4, 4] }, { sicht: 14.5, arg: 1, los: 0, zahl: 8, hatz: [6, 6] }, { sicht: 15, arg: 1.1, los: 0, zahl: 9, hatz: [7, 7] }];
export const G = { blick: 300, spaet: 70, frueh: 150, leise: quietSpeed, lauf: 1.8, sechzehn: 16, noetig: 8 };
// Erster Abschnitt. acht: ab hier trifft man gut. schreck: so lange stehen sie starr (Takte), auf acht Schritt oder näher.
// Bis „frueh“ Schritt nimmt der Schreck auf null ab, darüber laufen sie sofort. lohn: so viele Gefallene kosten nachts eine Streife
const TAG = { acht: 8, frueh: 12, schreck: 60, lohn: 4, lohnMax: 3, pause: 65, atem: 60, spd: 2.1 }; // pause: nach einem frühen Ende kommt der nächste Besuch bald, atem: aber nie sofort
// Der Kessel geht einmal hinüber, langsam, denn sie streiten. leine: so weit dürfen die eigenen Leute dabei hinaus
const KESSELZUG = { spd: 0.5, frist: 800, leine: 62 };
// Sichtweite in Schritt = Grundwert der Stufe mal diese Werte
const SICHT = {
  schleicht: 0.42, wald: 0.6, trage: 1.15, laeuten: 0.5, alarm: 1.5, hell: 2, werk: 0.9,
  liegt: 1.5,        // wer liegt, wird nur gefunden, wenn einer fast auf ihn tritt
  tritt: 0.6,        // steht die Streife und horcht, findet sie Liegende nur unmittelbar vor den Füßen
  liegtGesucht: 4.5, // im Alarm suchen sie den Boden ab. Nur im Versteck findet einen dann niemand
  zaun: 5,           // die Wachen eines Werks stehen im Kreis: so viel kommt zur Sicht ab der Mitte hinzu
  versteck: 5,       // Halbmesser eines Verstecks
  knapp: 3,          // so nah am Rand der Sicht warnt das Zeichen „knapp“
};
const WEGE = { je: 3 }; // so viele müssen auf jedem der beiden Wege ankommen
const TAGHELL = 33; // Stunde, ab der niemand mehr durchkommt: Die Nacht ist zu Ende
export const HELL = 31.3; // Stunde, ab der man doppelt so weit sieht: nach dem letzten Blickfenster
// Argwohn 0 bis 100, gerechnet jede halbe Sekunde. Bis zur Schwelle steigt er schnell, danach langsam: Die Warnung kommt früh und lässt Zeit
const ARG = { horcht: 30, vorher: [5, 10], nachher: [5, 0.5], faellt: 3, ruhig: 10, lehre: 0.9, mindest: 30 };
const STREIFE = { spd: 2, wende: 25, hoert: 30, schaut: 40, taub: 120 }; // Tempo, Halt an der Wende (Takte), so weit hören sie einander rufen. schaut: so lange stehen sie nach dem Läuten und sehen zur Burg. taub: so lange nach dem Horchen übersehen sie, wer liegen bleibt
const JAGD = { dauer: 260, sieht: 400, eil: 3.2, suche: 70, alarm: 420, leer: 900, laerm: 6 }; // sieht: so lange länger, wie sie jemanden im Blick haben. eil: Ausgeruhte sind schneller als ihr
// Vorausschau für den Rat an den Spieler. rand: so viel Luft braucht eine Gruppe um ihre Mitte, trage: Tempo mit Trage, zeigt: so weit vor dem Sichtkreis wird er eingezeichnet. sucht: so weit im Voraus wird die nächste Lücke gesucht, bereit: so früh heißt es, sich fertig zu machen. abseits: weiter neben ihrem Weg geht eine Gruppe erst über ein Versteck in der Nähe zurück
const VORAUS = { rand: 2, trage: 1.5, zeigt: 18, rundgang: 20, sucht: 400, bereit: 100, abseits: 12 };
const ZURUF = 100; // frühestens so viele Takte nach der letzten gleichen Meldung

const ST = w => STUFE[w.opt.difficulty] || STUFE[2], S = w => w.flags.g, klemm = (v, a, b) => Math.max(a, Math.min(b, v));
// Gebetszeiten der Nacht: Name, Stunde seit Mitternacht des ersten Tages
const STUNDEN = [['Vesper', 17], ['Komplet', 20], ['Mette', 24], ['Laudes', 27], ['Prim', 30]], TAG0 = '1264-02-05';
const GRUPPEN = [['elbing', 'Hedwigs', 'Hedwig', 2], ['koenigsberg', 'Ruprechts', 'Ruprecht', 1]]; // Weg, wessen Gruppe, wer führt, Trupptaste
const sag = (w, who, txt, x, z) => w.emit('say', { who, txt, x, z }), melde = (w, id, txt, lvl = 1, x, z) => w.emit('msg', { pl: 0, id: 'pr:' + id, lvl, x, z, txt, bild: lvl > 2 ? 'angriff' : lvl > 1 ? 'warnung' : 'hinweis' });
const lebt = (w, ids) => (ids || []).map(i => w.unit(i)).filter(u => u && u.hp > 0 && !u.rm), schick = (w, pl, L, x, z, o = 'move') => L.length && orderUnits(w, { pl, ids: L.map(u => u.id), o, x, z, quiet: 1 });
const leute = w => w.units.filter(u => u.pl === 0 && u.mil && u.u !== 'lord' && u.hp > 0 && !u.rm), drin = u => u.x > BURG2.x0 - 1 && u.x < BURG2.x1 + 2 && u.z > BURG2.z0 - 1 && u.z < BURG2.z1 + 2;
const stunde = w => (heute(w) - tagZahl(TAG0)) * 24, takt = (w, std) => w.t + (std - stunde(w)) / 24 * w.flags.kal.tag;
const mitte = L => ({ x: L.reduce((a, u) => a + u.x, 0) / L.length, z: L.reduce((a, u) => a + u.z, 0) / L.length });
const weit = (a, b) => hyp(a.x - b.x, a.z - b.z);
const naechster = (L, o) => L.reduce((b, u) => (!b || weit(u, o) < weit(b, o) ? u : b), null);
const ANGRIFF = new Set(['att', 'bld', 'wall']);
const ZAHLWORT = ['', 'Einer', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf', 'Dreizehn'];
// Dieselbe Meldung nicht im Sekundentakt. Der Takt der letzten steht im Zustand, damit ein Spielstand gleich weiterläuft
function meldeSelten(w, id, txt, lvl, x, z, pause = ZURUF) {
  const g = S(w), Z = g.gesagt ||= {};
  if (w.t - (Z[id] ?? -9999) < pause) return;
  Z[id] = w.t;
  melde(w, id, txt, lvl, x, z);
}

export function start(w) { w.flags.g = { akt: 1, still: 1, los: 0, probe: null, np: 0, tot: 0, leise: 0, uebung: 0, naechste: 0, blick: 0, wache: null, alarm: 0, streife: [], gruppe: { koenigsberg: [], elbing: [] }, da: { koenigsberg: 0, elbing: 0 }, laerm: 0, schlaege: 0, z: { geweckt: 0, zuspaet: 0, tote: 0 } }; }
export function wert(w, f) { const g = S(w); return f === 'akt' ? g.akt : f === 'leute' ? (g.akt >= 4 ? 99 : leute(w).length + g.da.koenigsberg + g.da.elbing) : f === 'proben' ? (g.probe ? g.np - 1 : g.np) : f === 'da' ? g.da.koenigsberg + g.da.elbing : f === 'koenigsberg' || f === 'elbing' ? g.da[f] : g[f] ?? 0; }

// ---------- I: Totstellen ----------
const PROBEN = [7.0, 8.5, 10.6];
const zumZaun = u => hyp(Math.max(0, BURG2.x0 - u.x), Math.max(0, BURG2.z0 - u.z, u.z - BURG2.z1));
const zumHof = u => hyp(Math.max(BURG2.x0 - u.x, 0, u.x - BURG2.x1), Math.max(BURG2.z0 - u.z, 0, u.z - BURG2.z1));
// Wie viele Streifen fehlen heute Nacht, weil am Tag so viele liegen geblieben sind?
export const streifenWeniger = g => Math.min(TAG.lohnMax, Math.floor(g.tot / TAG.lohn));
const geht = n => (n === 1 ? 'geht' : 'gehen');
const wenigerText = n => (n ? `${n === 1 ? 'eine Streife' : n === 2 ? 'zwei Streifen' : 'drei Streifen'} weniger` : 'noch keine weniger');

// Bei Tag geht niemand weit hinaus: erst gar nicht, am Nachmittag nur bis zum Kesselweg. Wer umkehren muss, erfährt den Grund
function zurueck(w, leine) {
  const g = S(w);
  if (w.t % 25 || w.t < (g.ruheT || 0)) return;
  const L = leute(w).filter(u => zumHof(u) > leine);
  if (!L.length) return;
  schick(w, 0, L, BURG2.x - 6, BURG2.z);
  if (g.trupp?.aus) return meldeSelten(w, 'zurueck', 'Das Feld ist wieder leer. Alle gehen zurück hinter den Zaun.', 1, L[0].x, L[0].z, 600);
  meldeSelten(w, 'zurueck', g.akt === 1
    ? 'Bei Tag kommt dort draußen keiner durch, und wer gesehen wird, verrät alle. Sie kehren um. Im Hof könnt ihr euch umstellen.'
    : 'So weit hinaus kommt bei Tag keiner durch. Sie kehren um.', 2, L[0].x, L[0].z);
}

const zielVon = (w, u) => (u.o?.k === 'move' && u.o.n >= 0 ? { x: u.o.n % w.nav.S % w.N + 0.5, z: (u.o.n % w.nav.S / w.N | 0) + 0.5 } : u);
// Wer sich am Zaun umlegen soll, bleibt drinnen: Eine Aufstellung reicht sonst über den Zaun hinweg, und die halbe Gruppe liefe durchs Tor hinaus
function bleibtImHof(w, L) {
  const innen = o => o.x > BURG2.x0 + 1 && o.x < BURG2.x1 - 1 && o.z > BURG2.z0 + 1 && o.z < BURG2.z1 - 1, Z = new Map(L.map(u => [u, zielVon(w, u)]));
  for (const [u, o] of Z) {
    if (o === u || innen(o) || zumHof(o) > 4) continue;
    let best = null;
    for (let x = BURG2.x0 + 1.5; x < BURG2.x1 - 1; x++) for (let z = BURG2.z0 + 1.5; z < BURG2.z1 - 1; z++) {
      const d = hyp(x - o.x, z - o.z);
      if ((best && d >= best.d) || w.nav.fixed[w.idx(x, z)] || [...Z.values()].some(q => q !== o && hyp(q.x - x, q.z - z) < 0.9)) continue;
      best = { x, z, d };
    }
    if (!best) continue;
    schick(w, 0, [u], best.x, best.z);
    Z.set(u, best);
  }
}

function teileGruppen(w, L) {
  const g = S(w), alle = L.slice().sort((a, b) => a.id - b.id);
  for (const u of alle) u.st = 'hold';
  const nahkampf = alle.filter(u => u.u === 'swordsman' || u.u === 'monk' || u.u === 'axeman');
  g.gruppe = { koenigsberg: nahkampf.map(u => u.id), elbing: alle.filter(u => !nahkampf.includes(u)).map(u => u.id) };
}

// Drei Besuche: ein Trupp aus dem Nordwerk, drei Mann mit Brot, ein großer Trupp aus dem Westwerk
function besuchKommt(w) {
  const g = S(w), k = g.np, brot = k === 1, W = WERKE2[k === 2 ? 0 : 1], ids = [];
  if (k === 2) abschnitt(w, heute(w), 60000); // beim letzten Besuch steht die Uhr fast, sonst läge die Non hinter der Vesper
  const n = brot ? 3 : 7 + k + (g.satt ? 2 : 0);
  for (let i = 0; i < n; i++) ids.push(w.addSoldier(i % 4 === 3 ? 'javelin' : 'spearman', 1, W.x + i % 4, W.z + 6 + (i / 4 | 0)).id);
  for (const u of lebt(w, ids)) { u.lau = 1; u.st = 'hold'; }
  g.probe = { ids, n, k, ph: 0, mauer: 0, ...(brot ? { brot: 1 } : null) };
  if (brot) w.flags.korbKommt = 1;
  g.np++;
  g.los = 0;
  schick(w, 1, lebt(w, ids), 100, brot ? 111 : SAMMEL[k][1] + (k ? 0 : 2));
  if (!brot) orderUnits(w, { pl: 1, ids, o: 'move', x: SAMMEL[k][0], z: SAMMEL[k][1], q: 1, quiet: 1 });
  for (const u of lebt(w, ids)) { if (u.o) u.o.spd = TAG.spd; for (const o of u.oq) o.spd = TAG.spd; }
  for (const u of lebt(w, ids)) { if (u.o) u.o.spd = TAG.spd; for (const o of u.oq) o.spd = TAG.spd; }
  melde(w, 'probe', [
    'Ein Trupp kommt aus dem Nordwerk nachsehen. Er wird nördlich vom Tor an den Zaun treten.',
    'Diesmal kommen nur drei. Sie haben einen Korb dabei.',
    `${w.flags.korbSchuss || g.tot ? 'Jetzt laufen sie, alle zugleich. Sie wollen es wissen.' : 'Jetzt laufen sie. Sie glauben, hier lebt keiner mehr.'} Sie kommen aus dem Westwerk, südlich vom Tor. Legt die Schützen dorthin um.`,
  ][k], 2, W.x, W.z + 6);
}

// Hat der Spieler selbst zum Angriff befohlen? Dann gilt das wie „Jetzt!“, statt wortlos zu verpuffen
function eigenerAngriff(w, L) {
  const g = S(w), A = L.filter(u => { if (ANGRIFF.has(u.o?.k) || u.o?.k === 'amove') return true; const V = verbandVon(w, u); return !!V && (V.bef === 'vor' || V.bef === 'sturm' || V.zg); });
  if (!A.length) return;
  if (g.probe) return feuer(w);
  for (const u of A) { u.o = null; u.oq = []; u.path = null; }
  melde(w, 'keinziel', 'Bei Tag stürmt hier niemand hinaus. Wartet, bis sie an den Zaun kommen.', 2, A[0].x, A[0].z);
}

// „Jetzt!“: Die Schützen schießen von ihrem Platz, alle anderen laufen durchs Tor und schlagen zu
function feuer(w) {
  const g = S(w), q = g.probe, P = lebt(w, q.ids);
  g.los = 1;
  q.lt = w.t;
  orderUnits(w, { pl: 1, ids: q.ids, o: 'stop', quiet: 1 }); // starr vor Schreck
  for (const u of P) u.cd = 20;
  for (const u of leute(w)) {
    u.cd = 0;
    const t = u.u === 'xbowman' || q.brot || ANGRIFF.has(u.o?.k) ? null : naechster(P, u);
    if (t) orderUnits(w, { pl: 0, ids: [u.id], o: 'att', tg: t.id, quiet: 1 });
  }
}

// Wie lange stehen sie starr, wenn der erste Bolzen aus dieser Entfernung kommt?
const schreck = d => TAG.schreck * klemm((TAG.frueh - d) / (TAG.frueh - TAG.acht), 0, 1);

function besuchFlieht(w, P) {
  const g = S(w), q = g.probe, w0 = q.weite ??= q.d;
  if (!q.flucht && (w.t - q.lt >= schreck(w0) || !P.length)) {
    q.flucht = 1;
    schick(w, 1, P, 104, 56);
    if (w0 >= TAG.frueh) melde(w, 'frueh', `Zu früh. Sie laufen, bevor der zweite Bolzen auf der Sehne liegt.${g.np < 3 ? ' Lasst den nächsten Trupp auf acht Schritt heran.' : ''}`, 2);
  }
  if (!q.flucht || (P.length && !P.every(u => u.z < 66 || u.x < 72))) return;
  const vorher = streifenWeniger(g), t = q.n - P.length;
  g.tot += t;
  const nachher = streifenWeniger(g);
  for (const u of P) u.rm = 1;
  besuchVorbei(w);
  const liegen = t ? `${ZAHLWORT[t] || t} von ihnen ${t === 1 ? 'bleibt' : 'bleiben'} liegen.` : 'Es ist wieder still. Getroffen habt ihr keinen.';
  melde(w, 'probeaus', liegen + (nachher > vorher ? ` Heute Nacht ${geht(nachher)} ${wenigerText(nachher)}.` : ''), 1);
  if (q.brot) w.flags.korbSchuss = 1;
}
function besuchVorbei(w) {
  const g = S(w), D = leute(w).filter(u => !drin(u) || u.o?.k === 'att');
  g.probe = null;
  g.los = 0;
  g.still = 1;
  g.pe = w.t;
  g.ruheT = w.t + 150; // sie sind schon auf dem Heimweg, niemand muss sie zurückrufen
  w.flags['probe' + g.np] = 1;
  schick(w, 0, D, BURG2.x - 6, BURG2.z);
}

function totstellen(w) {
  const g = S(w), L = leute(w);
  if (!g.da0) { g.da0 = 1; teileGruppen(w, L); }
  // Der nächste Besuch kommt zu seiner Stunde, nach einem frühen Ende aber bald: Nur warten ist kein Spiel
  if (!g.probe && g.np < 3 && (!g.np || w.t - (g.pe ??= w.t) > TAG.atem) && (stunde(w) >= PROBEN[g.np] || (g.np && w.t - g.pe > TAG.pause))) besuchKommt(w);
  if (!g.los) { eigenerAngriff(w, L); bleibtImHof(w, L); }
  if (g.probe?.brot && !g.los) return korb(w, g, L);
  const q = g.probe, P = lebt(w, q?.ids);
  if (q) {
    q.d = Math.round(P.length ? Math.min(...P.map(zumZaun)) : 99);
    if (g.los) besuchFlieht(w, P);
    else if (q.d <= 3 && ++q.mauer > 22) ueberDenZaun(w, L, P);
  }
  if (!g.los) zurueck(w, 3);
  // still heißt: niemand schießt und niemand schlägt
  if (!g.los) for (const u of L) { u.cd = 20; u.tg = 0; }
  if (!q?.flucht) for (const u of P) {
    u.cd = 20;
    u.tg = 0;
    if (u.o) u.o.spd = TAG.spd; // dicht beisammen, sonst liefe der Speerwerfer allein voraus und die anderen blieben außer Schussweite
    for (const o of u.oq) o.spd = TAG.spd;
    if (!g.los && !u.o && !u.oq.length && u.x < 105) schick(w, 1, [u], ...(SAMMEL[q.k] || TOR2));
  }
  if (g.np >= 3 && !g.probe && w.t - (g.pe ??= w.t) > 30) { g.akt = 2; w.flags.non = 1; g.kt = w.t; abschnitt(w, Math.max(heute(w), tagZahl(TAG0 + ' 15:00')), 60000); }
}
function ueberDenZaun(w, L, P) {
  const g = S(w), F = L.filter(u => u.u !== 'monk').slice(-2);
  for (const u of F) u.hp = 0;
  g.z.tote += F.length;
  g.tot += 1;
  for (const u of P) u.rm = 1;
  besuchVorbei(w);
  melde(w, 'ueber', 'Zu spät. Sie waren schon über dem Zaun, bevor jemand aufstand. Zwei von uns und einer von ihnen stehen nicht mehr auf.', 3, 112, 112);
}
// Zweiter Besuch: Drei Mann stellen einen Korb mit Brot vor das Tor. Wer sich nicht rührt, hat gewonnen. Schießen kann man auch, dann wissen sie Bescheid
function korb(w, g, L) {
  const q = g.probe, P = lebt(w, q.ids), d = P.length ? Math.min(...P.map(u => hyp(u.x - TOR2[0], u.z - TOR2[1]))) : 0; q.d = Math.round(d); q.t0 ??= w.t; for (const u of [...L, ...P]) { u.cd = 20; u.tg = 0; } zurueck(w, 3);
  if (!q.steht && (d < 10 || w.t - q.t0 > 700)) { q.steht = w.t; w.flags.korb = 1; melde(w, 'korb', 'Sie stellen einen Korb vor das Tor. Brot, noch warm. Dann warten sie, wer es holt.', 2, ...TOR2); }
  else if (q.steht && !q.heim && w.t - q.steht > 115) { q.heim = 1; schick(w, 1, P, 104, 56); }
  else if (q.heim && P.every(u => u.z < 80)) { for (const u of P) u.rm = 1; besuchVorbei(w); g.satt = 1; w.flags.korbLiegt = 1; melde(w, 'korbliegt', 'Sie sind fort. Der Korb steht noch da. Niemand hat sich gerührt.', 1, ...TOR2); }
}

// ---------- II: der Kessel ----------
const kesselWeg = () => hyp(KESSEL[1][0] - KESSEL[0][0], KESSEL[1][1] - KESSEL[0][1]);
function kesselKommt(w) {
  const g = S(w), [[x, z], [hx, hz]] = KESSEL, ids = [];
  for (let i = 0; i < 7; i++) ids.push(w.addSoldier('spearman', 1, x + i % 3, z + (i / 3 | 0)).id);
  const T = lebt(w, ids);
  for (const u of T) { u.lau = 1; u.st = 'defend'; }
  schick(w, 1, T, hx, hz, 'amove');
  g.trupp = { ids, t: w.t, frist: KESSELZUG.frist };
  g.los = 1;
  melde(w, 'trupp', 'Sieben Mann, dazwischen an einer Stange der Kessel. Sie streiten, wer ihn trägt, und kommen nur langsam voran.', 2, x, z);
}
function kessel(w) {
  const g = S(w), b = w.flags.buch['kap2.kessel'], laeuft = g.trupp && !g.trupp.aus;
  zurueck(w, laeuft ? KESSELZUG.leine : 14);
  if (b === 'überfallen' && !g.trupp) kesselKommt(w);
  if (b === 'gelassen') w.flags.kesselRuhe = 1;
  if (g.trupp && !g.trupp.aus) {
    const T = lebt(w, g.trupp.ids), frist = g.trupp.frist ?? 1100;
    for (const u of T) if (u.o?.k === 'amove' && !u.tg) u.o.spd = KESSELZUG.spd; else if (u.o?.spd) delete u.o.spd;
    if (!T.length) { g.trupp.aus = 1; w.flags.kesselDa = 1; g.kesselGut = 1; g.ruheT = w.t + 100; }
    else if (w.t - g.trupp.t > frist) { g.trupp.aus = 1; for (const u of T) u.rm = 1; w.flags.kesselWeg = 1; }
  }
  const fertig = b === 'gelassen' || g.trupp?.aus;
  if (fertig && w.flags.buch['kap2.verwundete'] && (leute(w).every(drin) || w.t - (g.ft ??= w.t) > 400)) nachtAn(w);
}

// ---------- III: die Nacht ----------
const lampe = (w, ids) => { const [u] = lebt(w, ids); if (u) u.licht = 1; };
function nachtAn(w) {
  const g = S(w), b = w.flags.buch;
  g.akt = 3; g.still = 1; g.los = 0; g.gesagt = {};
  stelle(w, TAG0 + ' 16:00', 6000);
  // Wer noch draußen ist, steht bei Einbruch der Nacht im Hof
  leute(w).filter(u => !drin(u)).forEach((u, i) => {
    const n = w.nav.nearest(BURG2.x - 7 + i % 6, BURG2.z - 1 + (i / 6 | 0), 0);
    u.x = u.hx = n % w.N + 0.5; u.z = u.hz = (n / w.N | 0) + 0.5; u.y = w.hAt(u.x, u.z);
    u.path = null; u.o = null; u.oq = [];
  });
  g.naechste = 0;
  g.betrunken = b['kap2.kessel'] === 'gelassen' ? 1 : -1;
  const n = klemm(Math.max(4, ST(w).zahl - streifenWeniger(g) - (g.kesselGut ? 2 : 0)) + (w.flags.korbSchuss ? 1 : 0), 4, STREIFEN.length);
  STREIFEN.slice(STREIFEN.length - n).forEach((P, i) => {
    const ids = [0, 1].map(k => w.addSoldier(k ? 'spearman' : 'javelin', 1, P[0][0] + k, P[0][1]).id);
    for (const u of lebt(w, ids)) { u.st = 'hold'; u.lau = 1; }
    lampe(w, ids);
    g.streife.push({ ids, arg: 0, P, i });
  });
  WERKE2.forEach((W, i) => { const ids = [0, 1, 2].map(k => w.addSoldier('spearman', 1, W.x + 5 * Math.cos(k * 2.1), W.z + 5 * Math.sin(k * 2.1)).id); for (const u of lebt(w, ids)) { u.st = 'hold'; u.lau = 1; } g.streife.push({ ids, arg: 0, werk: i }); });
  if (b['kap2.verwundete'] === 'getragen') {
    g.litterIds = [];
    g.litterEscaped = 0;
    for (let i = 0; i < 4; i++) {
      const u = w.addSoldier('militia', 0, BURG2.x - 2 + i * 2, BURG2.z + 5);
      u.hp = 20; u.cd = 10;
      g.gruppe.elbing.push(u.id);
      g.litterIds.push(u.id);
    }
    g.last = 1;
  }
  for (const u of leute(w)) { u.st = 'hold'; u.tg = 0; } w.flags.nacht = 1; (w.flags.wx ||= { k: 'clear', a: 0 }).want = 'clear'; w.flags.wx.lock = 1;
}

// ---- Sicht: eine Formel für Regel und Anzeige ----
export const versteckt = (w, u) => w.map.ter[w.idx(u.x, u.z)] === TER.FOREST || Object.values(VERSTECKE).some(K => K.some(([x, z]) => hyp(u.x - x, u.z - z) < SICHT.versteck));
const gesucht = w => w.t < S(w).alarm || w.t < (S(w).leerBis || 0);
const gangart = u => (!u.path ? 'liegt' : u.leis ? 'schleicht' : 'laeuft');
// Wie weit sieht die Streife (oder das Werk) q jemanden in dieser Gangart? o: { deckung, trage, in: Takte in der Zukunft }
export function sichtweite(w, q, gang, o = {}) {
  const zaun = q.werk === undefined ? 0 : SICHT.zaun;
  if (gang === 'liegt' && w.t < (q.taub || 0) && !gesucht(w)) return 0; // eben hat sie gehorcht und nichts gehört
  if (gang === 'liegt' && q.halt && !gesucht(w)) return zaun + SICHT.tritt;
  if (gang === 'liegt' && o.deckung && gesucht(w)) return 0;
  if (gang === 'liegt') return zaun + (gesucht(w) ? SICHT.liegtGesucht : SICHT.liegt);
  let r = ST(w).sicht;
  if (zaun) r *= SICHT.werk;
  if (stunde(w) > HELL) r *= SICHT.hell;
  if (w.t + (o.in || 0) < S(w).blick) r *= SICHT.laeuten;
  if (gesucht(w)) r *= SICHT.alarm;
  if (gang === 'schleicht') r *= SICHT.schleicht;
  if (o.deckung) r *= SICHT.wald;
  if (o.trage) r *= SICHT.trage;
  return zaun + r;
}
const sichtAuf = (w, q, u) => sichtweite(w, q, gangart(u), { deckung: versteckt(w, u), trage: litterIds(w).includes(u.id) });
// Von wo aus gesehen wird: bei einer Streife der Mann mit der Laterne, bei einem Werk die Mitte
const auge = (w, q, P = lebt(w, q.ids)) => (q.werk === undefined ? P[0] : P.length ? WERKE2[q.werk] : null);
const schlaeft = (w, q) => q.werk !== undefined && q.werk === S(w).betrunken && stunde(w) > 19.5 && !S(w).leer;
// Wen sieht q gerade am besten? n = 0 am Rand der Sicht bis 1 unmittelbar davor
function erblickt(w, q, L, P) {
  const A = auge(w, q, P);
  let best = null;
  if (!A || schlaeft(w, q)) return best;
  for (const u of L) {
    if (drin(u)) continue;
    const d = weit(A, u), r = sichtAuf(w, q, u);
    if (d < r && (!best || 1 - d / r > best.n)) best = { u, n: 1 - d / r };
  }
  return best;
}

// ---- Glocke ----
const uebt = w => leute(w).some(u => hyp(u.x - GLOCKE[0], u.z - GLOCKE[1]) < 15 && drin(u));
function laeute(w, selbst) { const g = S(w); g.blick = w.t + G.blick; g.naechste++; g.schlaege++; g.recht = (g.recht || 0) + 1; if (selbst) g.uebung++; if (g.naechste === 2) w.flags.komplet = 1; w.sfx('bell_church', ...GLOCKE); melde(w, 'schlag', `${STUNDEN[g.naechste - 1]?.[0] || 'Die Glocke'}. Draußen drehen sie die Köpfe zur Burg.${selbst && g.uebung === 2 ? ' Der Blinde kann es jetzt allein: Auch Ruprecht darf gehen.' : ''}`, 1, ...GLOCKE); }
function gebetszeit(w) {
  const g = S(w), N = STUNDEN[g.naechste];
  if (!N || g.leer) return; // ist der Alte gefunden, läutet niemand mehr
  const f = takt(w, N[1]);
  if (w.t >= f && uebt(w)) { laeute(w, 1); g.versagt = 0; return; } // steht jemand bei ihm, läutet er zur Zeit und lernt sie dabei
  if (w.t >= f && !g.versagt) {
    if (w.rng.next() < (g.uebung >= 2 ? 1 : 0.55 + 0.21 * g.uebung)) laeute(w, 0);
    else { g.versagt = 1; sag(w, 'blinder', g.z.zuspaet ? 'Verzählt. Ich war schon bei neunzig, dann hat einer gehustet.' : 'War das jetzt schon? Ich habe bis hundert gezählt. Oder zweimal bis fünfzig.', ...GLOCKE); }
  }
  if (w.t <= f + G.spaet || STUNDEN[g.naechste] !== N) return;
  g.naechste++; g.versagt = 0; g.z.zuspaet++;
  if (g.z.zuspaet > 1) for (const q of g.streife) q.arg = Math.max(q.arg, 40);
  if (g.wache) return;
  const ids = [0, 1, 2].map(k => w.addSoldier('spearman', 1, 84 + k, 100).id);
  for (const u of lebt(w, ids)) { u.st = 'hold'; u.lau = 1; }
  schick(w, 1, lebt(w, ids), TOR2[0] - 4, TOR2[1]);
  g.wache = { ids, t: w.t };
  melde(w, 'stumm', `${N[0]}, und keine Glocke. Drüben steht jemand auf und geht nachsehen.`, 3, 84, 100);
}
function wache(w, L) {
  const g = S(w);
  if (!g.wache) return;
  const W = lebt(w, g.wache.ids);
  if (!W.length) { g.wache = null; return; }
  if (g.wache.sah) { if (W.every(u => u.x < 76)) { for (const u of W) u.rm = 1; g.wache = null; } return; }
  if (!W.some(u => hyp(u.x - TOR2[0], u.z - TOR2[1]) < 8) && w.t - g.wache.t <= 500) return;
  g.wache.sah = 1;
  if (L.some(drin)) melde(w, 'zufrieden', g.z.zuspaet > 1 ? 'Einer von uns ruft hinaus, das Seil sei gefroren. Sie glauben es noch einmal.' : 'Hinter dem Zaun hustet einer von uns. Die Wache ist zufrieden und geht wieder schlafen.', 1);
  else if (!g.leer) {
    g.leer = 1;
    w.flags.leer = 1;
    g.leerBis = w.t + JAGD.leer;
    melde(w, 'leer', 'Das Tor ist offen, drinnen sitzt ein alter Mann am Seil. Sonst niemand. Jetzt wissen sie es und suchen das Feld ab. Von nun an läutet niemand mehr.', 3, ...TOR2);
    w.sfx('horn_attack', ...TOR2);
  }
  schick(w, 1, W, 70, 94);
}

// ---- Streifen ----
const HIMMEL = [['Norden', 0, -1], ['Osten', 1, 0], ['Süden', 0, 1], ['Westen', -1, 0], ['Nordwesten', -0.7, -0.7], ['Südwesten', -0.7, 0.7], ['Nordosten', 0.7, -0.7], ['Südosten', 0.7, 0.7]];
const richtung = (dx, dz) => HIMMEL.map(([n, x, z]) => [n, x * dx + z * dz]).sort((a, b) => b[1] - a[1])[0][0];
// Nächstes Versteck zu einem Punkt, am liebsten nicht dort, wo schon einer sucht
export function zuflucht(w, o) {
  const F = verfolger(w);
  return Object.values(VERSTECKE).flat().map(([x, z]) => ({ x, z, d: hyp(o.x - x, o.z - z), f: F.some(p => hyp(p.x - x, p.z - z) < 9) ? 20 : 0 }))
    .sort((a, b) => a.d + a.f - b.d - b.f)[0];
}
const wohin = (w, o) => { const v = zuflucht(w, o); return v.d < SICHT.versteck ? 'Hinlegen, hier im Versteck' : `Ins nächste Versteck, ${Math.round(v.d)} Schritt nach ${richtung(v.x - o.x, v.z - o.z)}, und hinlegen`; };
const verfolger = w => { const g = S(w); return [...g.streife.filter(q => q.jagd).flatMap(q => lebt(w, q.ids)), ...(g.rotten || []).filter(h => !h.heim).flatMap(h => lebt(w, h.ids))]; };

// Auf wen gehen Verfolger gerade los?
const gejagt = w => new Set(verfolger(w).filter(p => p.o?.k === 'att').map(p => p.o.id));

// Beide Männer gehen gleich schnell, warten an der Wende aufeinander und kehren zusammen um
function gehStreife(w, q, P) {
  const los = () => { schick(w, 1, P, q.P[q.zu][0] + 0.5, q.P[q.zu][1] + 0.5); q.steht = 0; };
  if (q.zu === undefined) { q.zu = 1; los(); }
  else if (q.steht) { if (w.t >= q.steht) { q.zu = 1 - q.zu; los(); } }
  else if (P.every(u => !u.o && !u.path)) q.steht = w.t + STREIFE.wende; // beide da, oder es geht nicht weiter: umkehren
  for (const u of P) if (u.o) u.o.spd = STREIFE.spd;
}
// Nach dem Horchen gehen sie den Teil ihres Weges, der von der Stelle wegführt: Da war nichts
function weiter(w, q, P) {
  if (!q.P) return schick(w, 1, P, WERKE2[q.werk].x, WERKE2[q.werk].z + 5);
  if (q.ort) { const f = k => hyp(q.P[k][0] - q.ort[0], q.P[k][1] - q.ort[1]); q.zu = f(0) > f(1) ? 0 : 1; }
  q.steht = w.t; // im nächsten Schritt los
  q.zu = 1 - q.zu;
}
function argwohn(w, q, P, L) {
  const g = S(w), s = ST(w), e = erblickt(w, q, L, P);
  if (e) {
    const [a, b] = q.halt ? ARG.nachher : ARG.vorher;
    g.seh = w.t;
    q.ort = [e.u.x, e.u.z];
    // Auf den ersten beiden Stufen zögert die erste Streife der Nacht länger: Da lernt man die Regel
    if (!e.u.path && !q.halt) q.arg = ARG.horcht; // fast auf einen getreten: sofort stehen bleiben
    q.arg += (a + b * e.n) * s.arg * (q.halt && q.lehre ? ARG.lehre : 1);
  } else q.arg -= q.halt ? ARG.ruhig : ARG.faellt;
  q.arg = klemm(q.arg, 0, 100);
  if (q.arg > ARG.horcht && !q.halt) {
    q.halt = w.t;
    q.arg = ARG.horcht + 1; // ab hier zählt die Warnzeit, gleich wie nah sie schon waren
    if (!g.gelernt && (w.opt.difficulty || 2) < 3) q.lehre = 1;
    if (q.P) orderUnits(w, { pl: 1, ids: q.ids, o: 'stop', quiet: 1 });
    const o = P[0], n = q.werk === undefined ? 'Eine Streife bleibt stehen und horcht.' : `Am ${WERKE2[q.werk].n} horcht eine Wache.`;
    melde(w, 'horch', `${n} Hinlegen, dann geht sie weiter.`, 2, o.x, o.z);
    w.sfx('yelp', o.x, o.z);
  } else if (q.halt && q.arg <= 0 && w.t - q.halt >= ARG.mindest) {
    if (q.lehre) { q.lehre = 0; g.gelernt = 1; }
    q.halt = 0;
    q.taub = w.t + STREIFE.taub;
    meldeSelten(w, 'ruhig', q.werk === undefined ? 'Sie hat nichts gehört und geht weiter.' : 'Die Wache hat nichts gehört.', 1, P[0].x, P[0].z);
    weiter(w, q, P);
  }
  if (q.halt && q.ort) for (const u of P) face(u, ...q.ort);
}
// Nach dem Läuten bleiben alle stehen und sehen zur Burg. Am Werk sehen sie hin, solange das Fenster offen ist
function schauZurBurg(w, q, P) {
  const g = S(w), seit = w.t - (g.blick - G.blick);
  if (q.werk !== undefined) { if (seit >= 0 && w.t < g.blick) for (const u of P) if (!u.path) face(u, BURG2.x, BURG2.z); return false; }
  if (seit >= 0 && seit < STREIFE.schaut && q.zu !== undefined) {
    if (!q.schaut) { q.schaut = 1; orderUnits(w, { pl: 1, ids: q.ids, o: 'stop', quiet: 1 }); }
    for (const u of P) face(u, BURG2.x, BURG2.z);
    return true;
  }
  if (q.schaut) { q.schaut = 0; if (!q.steht) schick(w, 1, P, q.P[q.zu][0] + 0.5, q.P[q.zu][1] + 0.5); }
  return false;
}
function streifen(w, L) {
  const g = S(w);
  let hoechster = 0;
  for (const q of g.streife) {
    const P = lebt(w, q.ids);
    if (!P.length) { q.jagd = 0; q.halt = 0; q.arg = 0; continue; } // wer tot ist, jagt nicht mehr
    if (q.jagd) { if (!jage(w, q, P, L)) { q.jagd = 0; q.arg = 0; q.halt = 0; q.such = 0; for (const u of P) { u.st = 'hold'; u.tg = 0; } weiter(w, q, P); } continue; }
    if (q.P) P[0].licht = 1;
    argwohn(w, q, P, L);
    hoechster = Math.max(hoechster, q.arg);
    if (q.arg >= 100) { q.lehre = 0; g.gelernt = 1; entdeckt(w, q, q.ort, 'Entdeckt! Sie rufen von Werk zu Werk.'); continue; }
    if (!q.halt && !schauZurBurg(w, q, P) && q.P) gehStreife(w, q, P);
    for (const u of P) { u.cd = 20; u.tg = 0; }
  }
  g.arg = Math.round(hoechster);
}

// ---- Alarm und Verfolgung ----
function alarmiere(w, n, txt, x, z) { const g = S(w); g.alarm = Math.max(g.alarm, w.t + n); melde(w, 'alarm', txt, 3, x, z); w.sfx('horn_attack', x, z); }
function entdeckt(w, q, ort, txt) {
  const g = S(w), o = { x: ort[0], z: ort[1] };
  g.z.geweckt++;
  alarmiere(w, JAGD.alarm, `${txt} Ins nächste Versteck und hinlegen.`, o.x, o.z);
  for (const s of g.streife) {
    const R = lebt(w, s.ids);
    if (!R.length || (s !== q && (s.werk !== undefined || weit(R[0], o) >= STREIFE.hoert))) continue;
    s.jagd = w.t + JAGD.dauer; s.ort = [...ort]; s.such = 0; s.halt = 0;
  }
  hatz(w, ort);
}
// Verfolger laufen zur letzten Stelle, an der sie jemanden sahen, und suchen dort kurz. false = sie geben auf
function jage(w, q, P, L) {
  const e = P.map(p => erblickt(w, { ids: [p.id] }, L, [p])).filter(Boolean).sort((a, b) => b.n - a.n)[0];
  if (w.t > q.jagd + (e ? JAGD.sieht : 0)) return false;
  if (e) {
    q.ort = [e.u.x, e.u.z];
    q.such = 0;
    const F = P.filter(p => p.o?.k !== 'att' || !w.unit(p.o.id) || w.t % 40 === 0);
    if (F.length) orderUnits(w, { pl: 1, ids: F.map(p => p.id), o: 'att', tg: e.u.id, quiet: 1 });
    for (const p of P) p.st = 'attack';
    return true;
  }
  const [x, z] = suchstelle(q.ort, P[0]);
  for (const p of P) {
    p.st = 'hold'; p.tg = 0; p.cd = 20;
    if (p.o?.k === 'att' || (!p.o && hyp(p.x - x, p.z - z) > 4)) schick(w, 1, [p], x, z);
  }
  if (!q.such && P.some(p => hyp(p.x - x, p.z - z) < 5)) q.such = w.t;
  return !(q.such && w.t - q.such > JAGD.suche);
}
// Ins Dickicht geht bei Nacht keiner hinein: Liegt die letzte Stelle in einem Versteck, suchen sie davor
function suchstelle([x, z], p) {
  const V = Object.values(VERSTECKE).flat().find(([a, b]) => hyp(a - x, b - z) < SICHT.versteck);
  if (!V) return [x, z];
  const d = hyp(p.x - V[0], p.z - V[1]) || 1, r = SICHT.versteck + 3;
  return [V[0] + (p.x - V[0]) / d * r, V[1] + (p.z - V[1]) / d * r];
}
// Entdeckt heißt: Aus dem nächsten Werk kommen Leute, die ausgeschlafen und satt sind. Je Stelle eine Rotte
function hatz(w, ort) {
  const g = S(w), W = naechster(WERKE2, { x: ort[0], z: ort[1] }), ids = [];
  if (g.rotten.some(h => !h.heim && hyp(h.ort[0] - ort[0], h.ort[1] - ort[1]) < STREIFE.hoert)) return;
  const [werfer, kolben] = ST(w).hatz;
  for (let i = 0; i < werfer + kolben; i++) ids.push(w.addSoldier(i < werfer ? 'javelin' : 'maceman', 1, W.x + 8 + i % 6, W.z + 8 + (i / 6 | 0)).id);
  for (const u of lebt(w, ids)) u.lau = 1;
  g.rotten.push({ ids, jagd: w.t + JAGD.dauer, ort: [...ort], heim: 0, von: [W.x + 8, W.z + 8] });
}
function hatzLaeuft(w, L) {
  const g = S(w), draussen = L.some(u => !drin(u));
  for (const h of g.rotten) {
    const R = lebt(w, h.ids);
    if (!h.heim && R.length && (!draussen || !jage(w, h, R, L))) {
      h.heim = w.t;
      for (const u of R) { u.st = 'hold'; u.tg = 0; }
      schick(w, 1, R, ...h.von);
    }
    for (const u of R) {
      if (!h.heim) { if (u.o) u.o.eil = JAGD.eil; continue; }
      u.tg = 0; u.cd = 20;
      if (hyp(u.x - h.von[0], u.z - h.von[1]) < 6 || w.t - h.heim > 400) u.rm = 1;
    }
  }
  g.rotten = g.rotten.filter(h => lebt(w, h.ids).length);
}
// Spielstände von vorher: eine einzige Hatz, Schleichen für alle zugleich
function altenStandNachziehen(w, L) {
  const g = S(w);
  g.rotten ||= [];
  if (g.hatz) { const R = lebt(w, g.hatz.ids), o = R[0] ? [R[0].x, R[0].z] : [0, 0]; g.rotten.push({ ids: g.hatz.ids, jagd: g.hatz.bis, ort: o, heim: 0, von: o }); g.hatz = null; }
  if (g.leise) { for (const u of L) u.leis = 1; g.leise = 0; }
}
function alarmEndet(w) {
  const g = S(w);
  if (w.t >= g.alarm || verfolger(w).length) return;
  g.alarm = w.t;
  melde(w, 'ruhe', g.leer ? 'Diese Verfolger seid ihr los.' : 'Niemand sucht mehr nach euch. Weiter von Versteck zu Versteck.', 1);
}

// ---- Die eigenen Leute ----
const werkBei = o => WERKE2.find(W => hyp(o.x - W.x, o.z - W.z) < 11);
// Ein Angriff bei Nacht ist erlaubt, aber laut. Ein Werk anzugreifen ist aussichtslos, und das sagt jemand
function kampfbefehle(w, L) {
  const g = S(w);
  for (const u of L) {
    if (!ANGRIFF.has(u.o?.k)) continue;
    const t = u.o.k === 'att' ? w.unit(u.o.id) : u.o.k === 'bld' ? (b => b && { x: b.cx, z: b.cz })(w.bld(u.o.id)) : { x: u.o.i % w.N, z: (u.o.i / w.N) | 0 };
    if (!t) continue;
    const W = werkBei(t);
    if (W && !verfolger(w).includes(t)) {
      u.o = null; u.oq = []; u.path = null; u.tg = 0;
      meldeSelten(w, 'werk', `Nein. Im ${W.n} schlafen über hundert, und ihr seid ${L.length}. Der Weg führt daran vorbei, nicht hindurch.`, 3, t.x, t.z);
    } else if (weit(u, t) < JAGD.laerm && !verfolger(w).length) {
      const q = g.streife.find(s => s.ids.includes(t.id)) || g.streife.filter(s => s.P && lebt(w, s.ids).length).sort((a, b) => weit(lebt(w, a.ids)[0], u) - weit(lebt(w, b.ids)[0], u))[0];
      entdeckt(w, q, [u.x, u.z], 'Kampflärm. Das hört jedes Werk.');
    }
  }
}
// Alle einer Gruppe gehen im selben Schritt. Mit Trage bestimmt sie das Tempo, sonst läuft man ohne Rüstung und Gepäck gleich schnell
function schritt(w, L) {
  const g = S(w), litters = litterIds(w), still = !verfolger(w).length;
  const traegt = L.filter(u => litters.includes(u.id) && u.o);
  for (const u of L) {
    const trage = litters.includes(u.id);
    if (still || trage || (!u.path && versteckt(w, u))) { // wer im Versteck liegt, verrät sich nicht durch einen Schuss
      u.cd = Math.max(u.cd, 10);
      u.tg = 0;
      u.holdShots = true; // sonst legt ein Schütze auf jede Laterne an und spannt im Stehen, statt zu liegen
    } else if (u.holdShots) delete u.holdShots;
    if (trage || !u.o || (u.o.k !== 'move' && u.o.k !== 'amove')) continue;
    const mit = traegt.some(q => weit(q, u) < 15);
    u.o.eil = mit ? marchSpeed(w, u) : u.leis ? G.leise : G.lauf;
  }
}
function ankunft(w, L) {
  const g = S(w), litters = litterIds(w);
  for (const k in WEG2) for (const u of L) if (hyp(u.x - WEG2[k].x, u.z - WEG2[k].z) < 9) { u.rm = 1; g.da[k]++; if (litters.includes(u.id) && g.litterEscaped != null) g.litterEscaped++; g.gruppe[k].includes(u.id) || (g.gemischt = 1); if (g.da[k] === 1) { w.flags['aus_' + k] = 1; } }
}
// Ist eine Gruppe ausgelöscht, sagt es jemand. Reichen die Übrigen für beide Wege nicht mehr, ist die Nacht verloren, ohne Nachspiel
function verluste(w) {
  const g = S(w), n = leute(w).length, fehlt = k => Math.max(0, WEGE.je - g.da[k]);
  if (fehlt('elbing') + fehlt('koenigsberg') > n || g.da.elbing + g.da.koenigsberg + n < G.noetig) {
    finish(w, false, `Es sind nicht mehr genug übrig. ${g.da.elbing + g.da.koenigsberg} haben den Waldrand erreicht, ${n} ${n === 1 ? 'ist' : 'sind'} noch auf dem Feld. Auf jedem Weg müssen drei ankommen, zusammen acht.`);
    return true;
  }
  for (const [k, wessen] of GRUPPEN) {
    if (lebt(w, g.gruppe[k]).length || !fehlt(k) || g['weg_' + k]) continue;
    g['weg_' + k] = 1;
    melde(w, 'verlust', `Von ${wessen.replace(/s$/, '')}s Gruppe lebt niemand mehr. Nach ${WEG2[k].n} müssen trotzdem noch ${fehlt(k) === 1 ? 'einer' : ZAHLWORT[fehlt(k)].toLowerCase()}: Schickt Leute aus der anderen Gruppe.`, 3);
  }
}
function nachtEndet(w) {
  const g = S(w);
  if (leute(w).length && stunde(w) <= TAGHELL) return;
  const zuSpaet = leute(w).length > 0;
  const n = g.da.koenigsberg + g.da.elbing; for (const u of leute(w)) { u.rm = 1; g.z.tote++; } if (n < G.noetig || Math.min(g.da.koenigsberg, g.da.elbing) < WEGE.je) return finish(w, false, n < G.noetig ? `${n === 0 ? 'Keiner von euch ist' : n === 1 ? 'Nur einer von euch ist' : `Nur ${n} von euch sind`} bis zum Waldrand gekommen${zuSpaet ? ', dann war es Tag' : ''}. Acht hätten es sein müssen. Die Glocke läutet noch eine Weile für niemanden.` : 'Nur einer der beiden Wege ist gegangen worden. Die Nachricht kommt an einem Ort an und fehlt am anderen.'); g.akt = 4; w.flags.schlaege = 1; g.reihe = { n: 0, bis: w.t + 100, aus: 0 };
}
function nacht(w) {
  const g = S(w), L = leute(w);
  altenStandNachziehen(w, L);
  gebetszeit(w);
  if (!w.flags.allein && g.uebung < 2 && L.length && !L.some(drin)) { w.flags.allein = 1; sag(w, 'blinder', g.uebung ? 'Ihr geht schon? Einmal habe ich es jetzt gehört. Ich versuche, daran zu denken.' : 'Ist noch jemand da? Allein habe ich noch nie geläutet. Mir hat keiner gesagt, wann.', ...GLOCKE); }
  if (!g.hell && stunde(w) > HELL) { g.hell = 1; if (L.length) melde(w, 'hell', `Es wird hell. Man sieht euch doppelt so weit, und in ${uhr(takt(w, TAGHELL) - w.t)} ist es Tag. Wer dann noch auf dem Feld ist, kommt nicht mehr fort.`, 3); }
  wache(w, L);
  kampfbefehle(w, L);
  streifen(w, L);
  hatzLaeuft(w, L);
  alarmEndet(w);
  schritt(w, L);
  ankunft(w, L);
  if (leute(w).length && verluste(w)) return;
  nachtEndet(w);
}

// ---------- IV: die Schläge danach ----------
const NOETIG = { koenigsberg: 14, elbing: 24 }; // so viele Schläge Vorsprung braucht der Weg
function schlaege(w) {
  const g = S(w), r = g.reihe; if (w.t < r.bis) return; const vor = (g.karren || 0); r.ziel ??= g.uebung ? Math.min(28, 7 + 5 * g.uebung + w.rng.int(4) + (ST(w).los ? 4 : 0)) : 2 + w.rng.int(2); /* wer ihm nie gesagt hat, wann es Zeit ist, hört nach zwei oder drei Schlägen nichts mehr */ if (g.leer) r.ziel = 0; /* gezählt wird, was er vorher gelernt hat */ if (!r.aus && r.n < r.ziel) { r.n++; r.bis = w.t + 18; w.sfx('bell_church', ...GLOCKE); if (r.n === 1) stelle(w, TAG0.replace('05', '06') + ' 09:00', 18 * 8); if (r.n === 6) w.flags.weit = 1; if (r.n === 14) w.flags.zwei = 1; return; }
  if (!r.aus) { r.aus = 1; r.bis = w.t + 90; w.flags[g.leer ? 'stilleLeer' : 'stille'] = 1; g.schlaege += r.n; return; }
  if (w.flags.fragen.length) return; // erst die Antwort, dann das Ende
  let n = 0; for (const k in NOETIG) { const v = Math.max(0, Math.ceil((NOETIG[k] - r.n - vor) / 2.5)); g.da[k + '_an'] = Math.max(0, g.da[k] - v); n += g.da[k + '_an']; } const b = w.flags.buch; b['kap2.da'] = n; b['kap2.schlaege'] = r.n;
  if (g.litterEscaped != null) b['kap2.litterEscaped'] = g.litterEscaped;
  finish(w, n >= G.noetig, n >= G.noetig && g.leer ? `Sie wussten es noch in derselben Nacht. ${n} von euch waren schneller.` : n >= G.noetig ? `${r.n} Schläge nach eurem Abzug schwieg die Glocke. Da wart ihr weit genug.` : `${g.leer ? 'Sie fanden den Alten allein am Seil, noch in derselben Nacht, und holten die Reiter.' : `Die Glocke schwieg nach ${r.n} Schlägen. ${g.uebung ? 'Das war zu früh.' : 'Niemand hatte dem Blinden gezeigt, wann es Zeit ist.'}`} ${n === 0 ? 'Keiner von euch kam an.' : n === 1 ? 'Nur einer von euch kam an.' : `Nur ${n} von euch kamen an.`}`);
}
// In welchen Häusern brennt Licht und raucht es? Bei den Totgestellten nirgends, nach dem Abzug nur noch in der Kapelle
function lichter(w) { const g = S(w); for (const b of w.blds) if (b.pl === 0 && !b.att) b.on = g.akt === 1 ? 0 : b.t === 'chapel' || (g.akt < 4 && b.t === 'house') ? 1 : 0; }
export function tick(w) { const g = S(w); if (w.t % 5) return; w.flags.finster = 1; if (w.t % 50 === 0 || w.t < 6) lichter(w); if (g.akt === 1) totstellen(w); else if (g.akt === 2) kessel(w); else if (g.akt === 3) nacht(w); else schlaege(w); }
// Für die Ansicht: Wer stellt sich tot oder hat sich im Schnee hingelegt?
export const liegt = (w, u) => { const g = S(w); return u.pl === 0 && u.u !== 'lord' && u.mil && !u.path && !u.tg && (g.akt === 1 ? !g.los : g.akt === 3 && !drin(u)); };
export function tat(w, a) { const g = S(w); if (a.was === 'karren') g.karren = a.n; }

// ---------- Befehle der Tafel und der Truppenleiste ----------
const ABSCHNITT = { jetzt: 1, laeuten: 3, leise: 3, warten: 3, hinlegen: 3, schleichen: 3, laufen: 3 };
const kann = {
  jetzt: w => (!S(w).probe ? 'Es ist niemand da' : S(w).los ? 'Sie laufen schon' : ''),
  laeuten: w => { const g = S(w), N = STUNDEN[g.naechste]; return g.leer ? 'Sie haben den Alten gefunden' : !N ? 'Die Nacht ist um' : w.t < takt(w, N[1]) - G.frueh ? `${N[0]} ist noch nicht` : !uebt(w) ? 'Es muss jemand beim Blinden stehen' : ''; },
  leise: () => '',
  schleichen: () => '',
  laufen: () => '',
  hinlegen: (w, L) => (L.some(u => !drin(u)) ? '' : 'Hinter dem Zaun sieht euch niemand'),
  // Zeit überspringen nur, solange wirklich nichts zu tun ist: Ist jemand draußen, wird gespielt
  warten: w => { const g = S(w), N = STUNDEN[g.naechste], r = N ? takt(w, N[1]) - w.t : 0; return !N || g.leer || r < 150 ? 'Es ist gleich so weit' : w.t < g.blick || gesucht(w) || g.wache || g.rotten?.length ? 'Drüben ist man noch wach' : leute(w).some(u => !drin(u)) ? 'Draußen ist noch jemand unterwegs' : ''; },
};
export function befehl(w, c) {
  const g = S(w);
  if (ABSCHNITT[c.was] !== g.akt) return { ok: false, why: 'Das geht jetzt nicht' };
  const L = c.ids ? leute(w).filter(u => c.ids.includes(u.id)) : leute(w), why = kann[c.was](w, L);
  if (why) return { ok: false, why };
  if (c.was === 'jetzt') feuer(w);
  if (c.was === 'laeuten') { laeute(w, 1); g.versagt = 0; }
  if (c.was === 'warten') { const N = STUNDEN[g.naechste]; abschnitt(w, heute(w) + (takt(w, N[1]) - w.t - 70) / w.flags.kal.tag, w.flags.kal.tag); }
  if (c.was === 'schleichen' || c.was === 'leise') { const an = L.every(u => u.leis); for (const u of L) u.leis = an ? 0 : 1; }
  if (c.was === 'laufen') for (const u of L) u.leis = 0;
  if (c.was === 'hinlegen') orderUnits(w, { pl: 0, ids: L.filter(u => !drin(u)).map(u => u.id), o: 'stop', quiet: 1 });
  return { ok: true };
}
// Gangarten für die Truppenleiste. ids = Auswahl; ohne Auswahl gelten alle
export function leiste(w, ids) {
  if (S(w).akt !== 3) return [];
  const L = ids?.length ? leute(w).filter(u => ids.includes(u.id)) : leute(w), leise = L.length > 0 && L.every(u => u.leis), aussen = L.filter(u => !drin(u)), ruht = aussen.length > 0 && aussen.every(u => !u.path), an = ruht ? 2 : 1; // 2: gilt erst, wenn sie wieder aufstehen
  const m = gang => Math.round(sichtweite(w, {}, gang));
  return [
    { was: 'laufen', n: 'Laufen', d: `Schnell, aber eine Streife sieht euch auf ${m('laeuft')} Schritt. Gut nach dem Läuten oder weit weg von jeder Laterne.`, an: L.some(u => !u.leis) ? an : 0, why: '' },
    { was: 'schleichen', n: 'Schleichen', d: `Halb so schnell, gesehen wird man erst auf ${m('schleicht')} Schritt. Im Wald noch später.`, an: leise ? an : 0, why: '' },
    { was: 'hinlegen', n: 'Hinlegen', d: 'Dasselbe wie Halt: Wer draußen stehen bleibt, liegt. Gefunden wird man nur, wenn einer fast auf einen tritt. Ein neuer Marschbefehl lässt alle aufstehen.', taste: 'H', an: ruht ? 1 : 0, why: kann.hinlegen(w, L) },
  ];
}

// Welche Zifferntaste welche Gruppe ruft. Die Oberfläche belegt danach ihre Trupps, die Handgriffe nennen dieselben Tasten
const trupps = w => (S(w).akt < 4 ? GRUPPEN.map(([k,,, n]) => ({ n, ids: [...S(w).gruppe[k]] })).filter(q => q.ids.length) : []);

// ---------- Was ist zu tun? ----------
const uhr = t => `${Math.floor(Math.max(0, t) / 600)}:${String(Math.floor(Math.max(0, t) % 600 / 10)).padStart(2, '0')}`;
const kette = k => [...VERSTECKE[k], [WEG2[k].x, WEG2[k].z]];
// Wie weit ist eine Gruppe? Nummer des nächsten Punktes ihrer Kette, allein aus der Lage der Leute bestimmt
export function naechstesVersteck(w, k) {
  const L = lebt(w, S(w).gruppe[k]).filter(u => !drin(u)), K = kette(k);
  if (!L.length) return { i: 0, x: K[0][0], z: K[0][1], n: K.length, d: 0, leute: 0 };
  const m = mitte(L), P = [[TOR2[0], TOR2[1]], ...K];
  let i = 0, nah = 1e9;
  for (let j = 0; j + 1 < P.length; j++) {
    const [a, b] = P[j], [c, d] = P[j + 1], f = klemm(((m.x - a) * (c - a) + (m.z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1), q = hyp(m.x - a - f * (c - a), m.z - b - f * (d - b));
    if (q < nah - 0.01) { nah = q; i = j; }
  }
  if (i < K.length - 1 && hyp(m.x - K[i][0], m.z - K[i][1]) < SICHT.versteck) i++;
  let [x, z] = K[i], um = 0;
  // Weit neben dem eigenen Weg, etwa nach einer Flucht: in Etappen zurück, statt quer durch alle Rundgänge
  if (nah > VORAUS.abseits) {
    const lang = hyp(m.x - x, m.z - z), [V] = Object.values(VERSTECKE).flat().map(([a, b]) => ({ a, b, d: hyp(m.x - a, m.z - b), e: hyp(x - a, z - b) }))
      .filter(q => q.d > SICHT.versteck && q.d < lang - 1 && q.e < lang).sort((p, q) => p.d + p.e - q.d - q.e);
    if (V) { x = V.a; z = V.b; um = 1; }
  }
  return { i, x, z, um, n: K.length, d: Math.round(hyp(m.x - x, m.z - z)), wo: richtung(x - m.x, z - m.z), leute: L.length, m };
}
const zurStrecke = (x, z, [a, b], [c, d]) => { const f = klemm(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1); return hyp(x - a - f * (c - a), z - b - f * (d - b)); };
// Abstand zum nächsten Rundgang einer lebenden Streife
function zumRundgang(w, x, z) {
  let nah = 99;
  for (const q of S(w).streife) {
    if (!q.P || !lebt(w, q.ids).length) continue;
    nah = Math.min(nah, zurStrecke(x, z, ...q.P));
  }
  return nah;
}
// Liegt eine Gruppe dort, wo gleich eine Streife geht? Dann: wohin ausweichen, solange die Streife noch weit ist
function weicht(w) {
  const g = S(w), R = g.streife.filter(q => q.P && lebt(w, q.ids).length), weg = (x, z) => zumRundgang(w, x, z);
  for (const [k, wessen] of GRUPPEN) {
    const L = lebt(w, g.gruppe[k]).filter(u => !drin(u));
    if (!L.length || L.some(u => u.path)) continue; // wer schon geht, ist gleich weg
    const { x, z } = mitte(L);
    if (weg(x, z) > 4 || R.some(q => lebt(w, q.ids).some(p => hyp(p.x - x, p.z - z) < 9))) continue;
    const [wo] = HIMMEL.map(([n, dx, dz]) => [n, Math.min(12, weg(x + dx * 10, z + dz * 10)) - (w.nav.fixed[w.idx(x + dx * 10, z + dz * 10)] ? 50 : 0)]).sort((a, b) => b[1] - a[1])[0];
    return `${wessen} Gruppe liegt auf dem Weg einer Streife. Zehn Schritt nach ${wo} ausweichen.`;
  }
  return '';
}
const horcher = w => S(w).streife.filter(q => q.halt && !q.jagd && lebt(w, q.ids).length);
// Bewegt sich jemand dort, wo gerade eine Streife horcht?
const regtSich = w => { const L = leute(w).filter(u => !drin(u) && u.path); return horcher(w).some(q => { const A = auge(w, q); return A && L.some(u => weit(A, u) < sichtAuf(w, q, u) + SICHT.knapp); }); };

// Käme eine Gruppe jetzt in dieser Gangart ungesehen bis zum nächsten Versteck? Rechnet ihren Weg und die Rundgänge voraus.
// Nur ein Rat für den Spieler, keine Regel: Die Streife kann inzwischen stehen bleiben und horchen
// ab: erst in so vielen Takten losgehen
export function wegFrei(w, k, gang, ab = 0) {
  const g = S(w), L = lebt(w, g.gruppe[k]), v = naechstesVersteck(w, k), von = v.m || { x: TOR2[0], z: TOR2[1] }, trage = L.some(u => litterIds(w).includes(u.id));
  const lang = hyp(v.x - von.x, v.z - von.z), dauer = lang / (gang === 'schleicht' ? G.leise : trage ? VORAUS.trage : G.lauf) * 10;
  return g.streife.every(q => {
    const P = lebt(w, q.ids);
    if (!P.length || schlaeft(w, q)) return true;
    const p = q.P ? { x: P[0].x, z: P[0].z } : { ...auge(w, q, P) };
    let zu = q.steht ? 1 - q.zu : q.zu ?? 1, ruht = q.halt ? ARG.mindest : q.steht ? Math.max(0, q.steht - w.t) : 0, arg = 0;
    for (let t = -ab; t <= dauer; t += 5) {
      const f = dauer ? Math.max(0, t) / dauer : 1, d = t < 0 ? 999 : hyp(von.x + (v.x - von.x) * f - p.x, von.z + (v.z - von.z) * f - p.z);
      const r = sichtweite(w, q, gang, { trage, in: t + ab }) + VORAUS.rand;
      arg = t < 0 ? 0 : d < r ? arg + (ARG.vorher[0] + ARG.vorher[1] * (1 - d / r)) * ST(w).arg : Math.max(0, arg - ARG.faellt);
      if (arg > ARG.horcht) return false; // ein Streifen am Rand der Sicht schadet nicht, erst das Horchen
      if (!q.P) continue;
      if (ruht > 0) { ruht -= 5; continue; }
      const [x, z] = q.P[zu], rest = hyp(x - p.x, z - p.z), s = STREIFE.spd / 2;
      if (rest <= s) { p.x = x; p.z = z; zu = 1 - zu; ruht = STREIFE.wende; } else { p.x += (x - p.x) / rest * s; p.z += (z - p.z) / rest * s; }
    }
    return true;
  });
}
const lehreLaeuft = w => { const g = S(w); return !!STUNDEN[g.naechste] && !g.leer && g.uebung < 2; };
// Wie steht es um eine Gruppe? wo: 'fort' | 'hof' | 'geht' | 'liegt', gang: womit sie jetzt durchkäme, sonst ''
function gruppenlage(w, [k, wessen, wer, taste]) {
  const L = lebt(w, S(w).gruppe[k]), aussen = L.filter(u => !drin(u)), geher = aussen.filter(u => u.path);
  let v = naechstesVersteck(w, k);
  const wo = !L.length ? 'fort' : aussen.length * 2 < L.length ? 'hof' : geher.length ? 'geht' : 'liegt';
  if (wo === 'geht') { // unterwegs zählt, wohin sie geschickt sind, nicht das nächste Versteck danach
    const o = mitte(geher.map(u => zielVon(w, u))), i = kette(k).findIndex(([x, z]) => hyp(o.x - x, o.z - z) < SICHT.versteck + 2);
    if (i >= 0) v = { ...v, i, um: 0, d: Math.round(weit(v.m, { x: kette(k)[i][0], z: kette(k)[i][1] })) };
  }
  const gang = wo === 'fort' || wo === 'geht' ? '' : wegFrei(w, k, 'laeuft') ? 'laeuft' : wo === 'liegt' && wegFrei(w, k, 'schleicht') ? 'schleicht' : '';
  let luecke = 0; // Takte, bis der Weg für Schleichende frei wird, 0 = keine in Sicht
  if (wo === 'liegt' && !gang) for (let ab = 10; ab <= VORAUS.sucht && !luecke; ab += 10) if (wegFrei(w, k, 'schleicht', ab)) luecke = ab;
  const ziel = v.um ? 'zurück zum hellen Versteck' : v.i === v.n - 1 ? `zum Weg nach ${WEG2[k].n}` : `zum ${v.i + 1}. Versteck`;
  return { k, wessen, wer, taste, L, aussen, v, wo, gang, luecke, ziel, bleibt: k === 'koenigsberg' && wo === 'hof' && lehreLaeuft(w) };
}
// Kurz am Gruppenknopf
function gruppenwort(w, q) {
  if (q.wo === 'geht') return `unterwegs ${q.ziel}`;
  if (q.wo === 'liegt') return w.t < S(w).alarm ? 'liegt still' : q.gang ? 'liegt, der Weg ist frei' : q.luecke ? `liegt, Weg frei in ${uhr(q.luecke)}` : 'liegt, eine Laterne ist im Weg';
  return q.bleibt ? 'bleibt beim Blinden' : 'wartet im Hof';
}

// Lage der Nacht in einem Satz und dazu die Handgriffe. sel: gewählte Leute. Ist eine Gruppe gewählt, gilt der Rat ihr
function nachtRat(w, sel = []) {
  const g = S(w), L = leute(w), N = STUNDEN[g.naechste], aussen = L.filter(u => !drin(u)), regt = aussen.some(u => u.path);
  const alle = GRUPPEN.map(q => gruppenlage(w, q)).filter(q => q.wo !== 'fort'), gewaehlt = q => q.L.every(u => sel.includes(u.id)); // alle, sonst blieben die Tragen zurück
  const klick = (...Q) => `[Rechtsklick] auf ${Q.length && Q.every(q => !q.v.um && q.v.i === q.v.n - 1) ? `die Marke „Nach ${WEG2[Q[0].k].n}“` : Q.some(q => !q.v.um && q.v.i === q.v.n - 1) ? 'die helle Marke' : 'das helle Versteck'}`, waehle = q => (gewaehlt(q) ? [] : [`[${q.taste}] wählt ${q.wessen} Gruppe`]), wahlen = Q => Q.flatMap(waehle);
  if (w.t < g.alarm) {
    if (!aussen.length) return ['Entdeckt. Wartet hinter dem Zaun, bis sie sich beruhigen.', []];
    // Wo suchen sie? Wer dort offen liegt, wird gefunden
    const orte = [...g.streife.filter(q => q.jagd), ...(g.rotten || []).filter(h => !h.heim)].map(q => q.ort).filter(Boolean);
    const J = gejagt(w), weg = alle.filter(q => q.aussen.length && q.aussen.some(u => J.has(u.id) || !versteckt(w, u) && (u.path || orte.some(([x, z]) => hyp(u.x - x, u.z - z) < 9))));
    if (!weg.length) return ['Entdeckt! Still liegen, bis die Suche endet.', []];
    return [`Entdeckt! ${weg.map(q => `${q.wessen} Gruppe: ${wohin(w, mitte(q.aussen))}`).join('. ')}.`, [...wahlen(weg), '„Laufen“, dann [Rechtsklick] ins nächste Versteck', 'Dort [H]: hinlegen. Im Dickicht suchen sie nicht']];
  }
  if (regtSich(w)) return ['Hinlegen! Eine Streife horcht.', [...wahlen(alle.filter(q => q.wo === 'geht')), '[H]: hinlegen. Bleibt es still, geht sie weiter']];
  if (aussen.length && !regt && horcher(w).length) return ['Bleibt liegen. Die Streife geht gleich weiter.', []];
  const los = alle.filter(q => !q.bleibt);
  if (w.t < g.blick - 30 && !los.some(q => gewaehlt(q) && q.gang === 'schleicht')) { // hat der Spieler schon eine Gruppe in der Hand, die losschleichen kann, gilt der Rat ihr
    const Q = los.filter(q => q.gang === 'laeuft'), geht = los.filter(q => q.wo === 'geht');
    if (Q.length) return [`Lauft! ${Q.map(q => `${q.wessen} Gruppe ${q.ziel}`).join(', ')}.`, [...wahlen(Q), '„Laufen“, dann ' + klick(...Q)]];
    const q = geht.find(gewaehlt) || geht[0];
    if (q) return [`Lauft! ${q.wessen} Gruppe ${q.ziel}, noch ${q.v.d} Schritt.`, [...(q.aussen.every(u => u.leis) ? [...waehle(q), 'Sie schleicht noch: „Laufen“ drücken'] : []), 'Horcht eine Streife: [H] hinlegen']];
  }
  const aus = weicht(w);
  if (aus) return [aus, ['[Rechtsklick] neben den eingezeichneten Rundgang']];
  if (lehreLaeuft(w) && L.some(drin) && !uebt(w)) return [`Stellt jemanden zum Blinden. Er muss noch ${g.uebung ? 'einmal' : 'zweimal'} hören, wann es Zeit ist.`, [...wahlen(alle.filter(q => q.k === 'koenigsberg')), '[Rechtsklick] auf die Marke „Zum Blinden“']];
  const D = los.filter(q => q.aussen.length), q = D.find(q => q.gang && gewaehlt(q)) || D.find(q => q.gang) || D.find(gewaehlt) || D.find(q => q.wo === 'liegt') || D[0], hof = los.find(q => q.wo === 'hof' && gewaehlt(q));
  if (q && (q.gang || !hof)) { // wer losgehen kann, geht vor, auch wenn gerade die andere Gruppe gewählt ist
    if (q.wo === 'geht' || q.wo === 'hof') return [`${q.wessen} Gruppe ist unterwegs ${q.ziel}, noch ${q.v.d} Schritt.`, ['Horcht eine Streife: [H] hinlegen']];
    if (q.luecke && q.luecke <= VORAUS.bereit) return [`Macht euch bereit. In ${uhr(q.luecke)} ist der Weg frei: ${q.wessen} Gruppe ${q.ziel}.`, [...waehle(q), '„Schleichen“ wählen und warten']];
    if (!q.gang && w.t < (g.leerBis || 0)) return [`Bleibt liegen. Sie suchen das ganze Feld ab, noch ${uhr(g.leerBis - w.t)}.`, []];
    if (!q.gang && !q.luecke) return [`Zu viele Laternen auf dem Weg von ${q.wessen} Gruppe. Schleicht trotzdem, Stück für Stück.`, [...waehle(q), '„Schleichen“, dann ' + klick(q), '[H], sobald eine Streife horcht']];
    if (!q.gang) return [`Wartet. Eine Laterne ist auf dem Weg von ${q.wessen} Gruppe, noch ${uhr(q.luecke)}.`, ['Liegen bleiben, bis sie sich entfernt', 'Oder los, und [H], sobald sie horcht']];
    return [`Der Weg ist frei. ${q.wessen} Gruppe ${q.ziel}, ${q.v.d} Schritt nach ${q.v.wo}.`, [...waehle(q), `„${q.gang === 'laeuft' ? 'Laufen' : 'Schleichen'}“, dann ${klick(q)}`]];
  }
  const Q = los.length ? los : alle, namen = Q.map(q => q.wer).join(' und ');
  if (!N || g.leer) return [`${g.hell ? 'Es ist hell, geht sofort' : 'Geht, bevor es hell wird'}: ${Q.map(q => `${q.wessen} Gruppe ${q.ziel}`).join(', ') || 'alle zum nächsten Versteck'}.`, [...wahlen(Q), '„Schleichen“, dann ' + klick(...Q)]];
  const r = takt(w, N[1]) - w.t;
  return [`${N[0]} läutet ${r > 0 ? `in ${uhr(r)}` : 'gleich'}. Dann ${Q.length > 1 ? 'laufen' : 'läuft'} ${namen || 'ihr'} los.`, [...(uebt(w) || lehreLaeuft(w) ? [] : ['Niemand steht beim Blinden: Er muss die Zeit selbst treffen']), ...wahlen(Q), 'Nach dem Läuten: ' + klick(...Q)]];
}
// Liegen die Schützen schon dort, wo sie freie Linie auf den nächsten Trupp haben?
function liegenRichtig(w, k) {
  const P = SCHUETZENPLATZ[k], X = leute(w).filter(u => u.u === 'xbowman');
  return !P || X.map(u => zielVon(w, u)).filter(o => hyp(o.x - P[0], o.z - P[1]) < 4.5).length > X.length / 2;
}
function tagRat(w) {
  const g = S(w), q = g.probe, k = q ? q.k ?? g.np - 1 : g.np, um = k < 3 && !liegenRichtig(w, k);
  const umlegen = ['[2] wählt Hedwigs Gruppe mit den Schützen', '[Rechtsklick] auf den hellen Platz am Zaun'];
  if (!q) return g.np >= 3 ? ['Bleibt liegen. Zur Non läutet der Blinde.', []] : ['Bleibt liegen. Es kommt bald jemand nachsehen.', um ? umlegen : []];
  if (g.los) return q.flucht ? ['Lasst sie laufen und legt euch wieder hin.', []] : ['Schießt, bis sie laufen.', []];
  if (q.brot) return q.heim ? ['Nicht rühren, bis sie fort sind.', []] : ['Ein Brotkorb. Rührt euch nicht.', ['Nichts tun ist hier richtig']];
  if (q.mauer) return ['Jetzt! Sie klettern über den Zaun!', []];
  if (q.d <= TAG.acht) return [`Jetzt! Nur noch ${q.d} Schritt zum Zaun.`, []];
  if (um) return [`Noch ${q.d} Schritt. Legt die Schützen um, sie haben keine freie Linie.`, umlegen];
  return [q.d > G.sechzehn ? `Noch ${q.d} Schritt. Lasst sie auf acht heran.` : `Noch ${q.d} Schritt. Bereithalten!`, ['Bei acht Schritt: „Jetzt!“ drücken']];
}
// Was (Satz) und wie (Handgriffe)
function anleitung(w, sel) {
  const g = S(w), aussen = leute(w).filter(u => !drin(u)).length;
  if (g.akt === 1) return tagRat(w);
  if (g.akt === 3) return nachtRat(w, sel);
  if (g.akt === 2) {
    if (g.trupp && !g.trupp.aus) return ['Fangt den Kessel zwischen Westwerk und Nordwerk ab.', ['[1], dann [Umschalt] + [2]: alle wählen', '[X], dann auf die Marke „Hier abfangen“ klicken']];
    if (w.flags.fragen.length) return ['Sie warten auf eure Antwort.', []];
    return aussen ? [`Alle zurück hinter den Zaun. ${aussen} ${aussen === 1 ? 'ist' : 'sind'} noch draußen.`, ['[1], dann [Umschalt] + [2]: alle wählen', '[Rechtsklick] in den Hof']] : ['Gleich wird es dunkel.', []];
  }
  return [w.flags.fragen.length ? 'Hedwig wartet auf eure Antwort.' : g.leer ? 'Sie haben den Alten gefunden und suchen euch schon.' : g.reihe.aus ? 'Es ist still.' : 'Jeder Schlag ist Vorsprung. Zählt mit.', []];
}
// Eine Zeile, die immer stimmt: Was ist jetzt dran?
export const rat = w => anleitung(w)[0];

// Auftragskarte: erklärt den Abschnitt, sobald er beginnt
function karte(w) {
  const g = S(w), b = w.flags.buch;
  if (g.akt === 1) return { id: 'mb2.tag', titel: 'Totstellen', text: 'Ihr seid die letzte Besatzung von Bartenstein, im vierten Winter eingeschlossen und ohne Korn. Heute Nacht wollt ihr fort. Bis dahin sollen die Belagerer glauben, hier lebe keiner mehr.', punkte: [
    'Dreimal kommt jemand nachsehen. Wo der Trupp stehen bleibt, seht ihr am Zaun.',
    'Die Schützen liegen am Zaun richtig. Kommt ein Trupp anderswo, zeigt ein heller Ring, wohin sie müssen.',
    'Bei acht Schritt „Jetzt!“. Früher laufen sie davon, später sind sie über dem Zaun.',
    `Je ${ZAHLWORT[TAG.lohn].toLowerCase()} Gefallene fehlt heute Nacht eine Streife.`] };
  if (g.akt === 2) return b['kap2.kessel'] === 'überfallen' ? { id: 'mb2.kessel', titel: 'Der Kessel', text: 'Sieben Mann tragen den Kessel vom Westwerk ins Nordwerk. Gelingt der Überfall, gehen nachts zwei Streifen weniger.', punkte: [
    'Schickt alle durchs Westtor zur Marke „Hier abfangen“.', 'Beeilt euch: Der Kessel geht nur einmal hinüber.', 'Danach alle zurück hinter den Zaun.'] } : null;
  if (g.akt === 3) return { id: 'mb2.nacht', titel: 'Die Nacht', text: 'Zwei Gruppen müssen durch den Ring: Hedwig nach Elbing im Südwesten, Ruprecht nach Königsberg im Norden. Es genügt, wenn acht ankommen, auf jedem Weg mindestens drei. Der Blinde bleibt und läutet, damit es drüben niemand merkt.', punkte: [
    'Nach jedem Läuten schauen die Wachen eine halbe Minute zur Burg: dann laufen.',
    'Sonst schleichen, von Versteck zu Versteck.',
    'Horcht eine Streife, hinlegen. Dann geht sie weiter.',
    'Ruprecht bleibt beim Blinden, bis der zweimal geübt hat. Solange läutet er von selbst zur Zeit.'] };
  return { id: 'mb2.schlaege', titel: 'Der Blinde läutet', text: 'Ihr seid draußen. Solange die Glocke läutet, glauben sie drüben, ihr wärt noch da.', punkte: [`Nach ${NOETIG.koenigsberg} Schlägen ist Ruprecht weit genug, nach ${NOETIG.elbing} Hedwig.`, 'Schweigt die Glocke früher, holen Reiter die Letzten ein.', 'Wie lange er durchhält, hängt davon ab, wie oft er geübt hat.'] };
}

// ruhig: niemand ahnt etwas. wach: Argwohn steigt. knapp: Es wird gehorcht, jetzt liegen
export const argwohnStufe = a => (a > ARG.horcht ? 'knapp' : a > 0 ? 'wach' : 'ruhig');
// Solange eine steht und horcht, gilt „knapp“, auch wenn ihr Argwohn schon wieder fällt
const nachtStufe = w => (horcher(w).length ? 'knapp' : argwohnStufe(S(w).arg));

// ctx.sel: gewählte Einheiten, für die Gangarten in der Truppenleiste
export function tafel(w, ctx = {}) {
  const g = S(w), Z = [], K = [], zl = (a, b, t) => Z.push([a, b, t || '']), kn = (id, n, d) => K.push({ was: id, n, d, why: kann[id](w) }); let satz = '';
  if (g.akt === 1) {
    satz = g.los ? (g.probe?.flucht ? 'Sie laufen.' : 'Alle sind auf den Beinen und schießen.') : '';
    if (g.probe) { const d = g.probe.d; zl('Sie sind entfernt', `${d} Schritt`, d <= TAG.acht ? 'gut' : ''); } else if (g.np < 3) zl('Besuche bisher', `${g.np} von 3`);
    const tot = g.tot + (g.los && g.probe ? g.probe.n - lebt(w, g.probe.ids).length : 0), n = streifenWeniger({ tot });
    if (tot || g.np) zl('Von ihnen gefallen', String(tot));
    zl('Streifen heute Nacht', wenigerText(n), n ? 'gut' : '');
    kn('jetzt', 'Jetzt!', 'Alle stehen auf und schlagen los. Jeder, der hier liegen bleibt, fehlt heute Nacht in den Streifen. Am Zaun ist es zu spät.');
  } else if (g.akt === 2) {
    const laeuft = g.trupp && !g.trupp.aus;
    satz = '';
    if (laeuft) zl('Bis er im Nordwerk ist', uhr((g.trupp.frist ?? 1100) - w.t + g.trupp.t));
    zl('Streifen heute Nacht', wenigerText(streifenWeniger(g)), streifenWeniger(g) ? 'gut' : '');
  } else if (g.akt === 3) {
    const N = g.leer ? null : STUNDEN[g.naechste];
    satz = g.leer ? 'Sie wissen, dass die Burg leer ist. Es läutet nicht mehr.' : g.hell ? 'Man sieht euch doppelt so weit.' : '';
    if (w.t < g.blick) zl('Sie sehen zur Burg', `noch ${uhr(g.blick - w.t)}`, 'gut');
    if (N && leute(w).some(u => !drin(u))) { const r = takt(w, N[1]) - w.t; zl(N[0], r > 0 ? `in ${uhr(r)}` : `seit ${uhr(-r)} fällig`, r < 60 ? 'schlecht' : ''); }
    const stufe = nachtStufe(w);
    if (g.hell) zl('Bis es Tag ist', uhr(takt(w, TAGHELL) - w.t), 'schlecht');
    if (stufe !== 'ruhig') zl('Argwohn', { wach: 'sie werden unruhig', knapp: 'eine Streife horcht' }[stufe], stufe);
    if (!g.leer) zl('Der Blinde hat geübt', `${g.uebung} von 2 Mal`, g.uebung >= 2 ? 'gut' : '');
    if (!kann.laeuten(w)) kn('laeuten', 'Läuten', 'Jetzt schon, statt auf die Zeit zu warten.');
    if (N && !kann.warten(w)) K.push({ was: 'warten', art: 'zeit', n: `Warten bis zur ${N[0]}`, d: 'Alle sind noch im Hof. Springt kurz vor das Läuten.', why: '' });
  } else { satz = g.leer ? 'Es läutet niemand mehr.' : ''; zl('Schläge seit dem Abzug', String(g.reihe.n)); for (const [k,, wer] of [...GRUPPEN].reverse()) { const fehlt = NOETIG[k] - g.reihe.n - (g.karren || 0); zl(`${wer} nach ${WEG2[k].n}`, fehlt > 0 ? `noch ${fehlt} ${fehlt === 1 ? 'Schlag' : 'Schläge'}` : 'weit genug', fehlt > 0 ? '' : 'gut'); } }
  if (g.akt >= 2 && g.akt < 4) for (const G of [...GRUPPEN].reverse()) { const L = lebt(w, g.gruppe[G[0]]); if (L.length) K.push({ was: 'waehle', n: `${G[1]} Gruppe, ${L.length} Leute`, d: g.akt === 3 ? gruppenwort(w, gruppenlage(w, G)) : '', why: '', trupp: G[3], ids: L.map(u => u.id) }); }
  const stufeJetzt = g.akt === 3 ? nachtStufe(w) : 'ruhig', [naechstes, wie] = anleitung(w, ctx.sel), ort = (ids, n) => { const [u] = lebt(w, ids); return u ? [{ x: Math.round(u.x), z: Math.round(u.z), n }] : []; };
  return { uhr: g.akt < 4, naechstes, wie, argwohn: stufeJetzt, leiste: leiste(w, ctx.sel), trupps: trupps(w), karte: karte(w), art: 'glocke', satz, zeilen: Z, knoepfe: K, orte: g.akt === 1 && g.probe ? ort(g.probe.ids, 'Wer da kommt') : g.akt === 2 && g.trupp && !g.trupp.aus ? ort(g.trupp.ids, 'Der Kessel') : [] }; // nachts zeigen die Marken im Gelände die Wege
}

// ---------- Weltbild: was die Oberfläche ins Gelände zeichnet ----------
// Rein lesend. ctx = { bau, sel: [gewählte ids] }. Zusatzfelder über die Absprache hinaus: gruppe (Weg), gilt (Kreis der jetzigen Gangart)
export function weltbild(w, ctx = {}) {
  const g = S(w), B = { marken: [], wege: [], kreise: [], zeichen: [] };
  if (g.akt === 1) weltbildTag(w, B);
  else if (g.akt === 2) weltbildKessel(w, B);
  else if (g.akt === 3) weltbildNacht(w, B, ctx.sel || []);
  return B;
}
function weltbildTag(w, B) {
  const g = S(w), q = g.probe, k = q ? q.k ?? g.np - 1 : g.np === 1 ? 2 : g.np; // während des Korbs und davor zählt schon der nächste Trupp
  const halt = SAMMEL[k], platz = SCHUETZENPLATZ[k];
  if (q?.brot) {
    if (q.steht) B.marken.push({ x: TOR2[0] - 2, z: TOR2[1], n: 'Der Korb', art: 'ort', r: 1.5 });
    return;
  }
  if (q) {
    const v = naechster(lebt(w, q.ids).map(u => ({ x: u.x, z: u.z, d: zumZaun(u) })), { x: BURG2.x0, z: halt[1] });
    if (v && !g.los) B.wege.push({ pts: [[v.x, v.z], ...(v.x > 102 && v.z < 100 ? [[101, halt[1]]] : []), halt], art: 'feind' });
    if (v && !q.flucht) B.marken.push({ id: 'trupp', x: v.x, z: v.z, n: `${q.d} Schritt`, art: 'gefahr', r: 2 });
  }
  if (!platz || g.los) return;
  B.marken.push({ x: halt[0], z: halt[1], n: 'Hier treten sie an den Zaun', art: 'gefahr' });
  if (!liegenRichtig(w, k)) B.marken.push({ x: platz[0], z: platz[1], r: 3, n: 'Schützen hierher', art: 'ziel' });
  B.kreise.push({ x: BURG2.x0, z: halt[1], r: TAG.acht, art: 'hoer', n: 'Acht Schritt: „Jetzt!“' });
}
function weltbildKessel(w, B) {
  const g = S(w);
  if (!g.trupp || g.trupp.aus) return;
  const T = lebt(w, g.trupp.ids), [a, b] = KESSEL;
  B.wege.push({ pts: [T.length ? [T[0].x, T[0].z] : a, b], art: 'feind' });
  B.marken.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, n: 'Hier abfangen', art: 'ziel' });
  if (T.length) B.marken.push({ id: T[0].id, x: T[0].x, z: T[0].z, n: 'Der Kessel', art: 'gefahr' });
}
function weltbildNacht(w, B, sel) {
  const g = S(w), L = leute(w), aussen = L.filter(u => !drin(u)), litters = litterIds(w);
  for (const W of WERKE2) B.marken.push({ x: W.x, z: W.z, n: W.n, art: 'gefahr' });
  const strecken = []; // was die Gruppen als Nächstes gehen, je [Anfang, Ende]
  let rest = []; // alle Punkte der Wege, die noch vor ihnen liegen
  if (lehreLaeuft(w) && L.some(drin) && !uebt(w)) B.marken.push({ id: 'blinder', x: GLOCKE[0] - 2, z: GLOCKE[1] + 3, r: 2.5, n: 'Zum Blinden', art: 'ziel' });
  for (const [k, wessen] of GRUPPEN) {
    if (!lebt(w, g.gruppe[k]).length && g.da[k] >= WEGE.je) continue; // ist die Gruppe verloren, müssen andere diesen Weg gehen
    const v = naechstesVersteck(w, k), K = kette(k), letzte = K.length - 1, bleibt = k === 'koenigsberg' && !v.leute && lehreLaeuft(w); // Ruprecht übt noch: sein Weg wartet, blass
    K.forEach(([x, z], i) => { B.marken.push({ id: `${k}${i}`, x, z, r: i < letzte ? SICHT.versteck : 9, n: i < letzte ? (i === v.i && !bleibt && !v.um ? `${wessen} Versteck` : '') : `Nach ${WEG2[k].n}`, art: i === v.i && !bleibt && !v.um ? 'ziel' : 'ort', gruppe: k, ...(i < v.i ? { hinter: 1 } : null) }); }); // auch die erreichten: Im Alarm sind sie die Zuflucht
    if (bleibt) continue;
    const pts = [v.m ? [v.m.x, v.m.z] : [...TOR2], ...(v.um ? [[v.x, v.z]] : []), ...K.slice(v.i)];
    if (v.um) B.marken.push({ id: k + 'um', x: v.x, z: v.z, r: SICHT.versteck, n: `${wessen} Versteck`, art: 'ziel', gruppe: k });
    B.wege.push({ pts, art: 'weg', gruppe: k });
    strecken.push([pts[0], pts[1]]);
    rest = rest.concat(pts.slice(1).map((p, i) => [pts[i], p]));
  }
  // Der Sichtkreis gilt für die Gewählten draußen, sonst für die Leute, die der Streife am nächsten sind
  const gewaehlt = L.filter(u => sel.includes(u.id));
  for (const q of g.streife) {
    const P = lebt(w, q.ids), A = auge(w, q, P);
    if (!A) continue;
    // Nur was die eigenen Leute angeht: Rundgänge an ihren Wegen, Sichtkreise in ihrer Nähe. Alles auf einmal wäre ein Knäuel
    const nahe = (P, m) => P.some(([a, b]) => zurStrecke(A.x, A.z, a, b) < m), rund = q.P && [0, 0.25, 0.5, 0.75, 1].some(f => rest.some(([a, b]) => zurStrecke(q.P[0][0] + (q.P[1][0] - q.P[0][0]) * f, q.P[0][1] + (q.P[1][1] - q.P[0][1]) * f, a, b) < VORAUS.rundgang));
    if (rund) B.wege.push({ pts: q.P.map(p => [...p]), art: 'streife' });
    if (schlaeft(w, q)) { for (const p of P) B.zeichen.push({ id: p.id, z: 'schlaeft' }); continue; }
    const naher = naechster(aussen.length ? aussen : L, A), R = gewaehlt.length ? gewaehlt : naher ? [naher] : [];
    const o = { trage: R.some(u => litters.includes(u.id)) }, leise = R.length > 0 && R.every(u => u.leis), wo = q.P ? { id: P[0].id } : { x: A.x, z: A.z };
    const r = sichtweite(w, q, 'laeuft', o);
    if (q.jagd || nahe(strecken, r + VORAUS.zeigt) || aussen.some(u => weit(u, A) < r + VORAUS.zeigt)) B.kreise.push({ ...wo, r, art: 'sicht', gilt: leise ? 0 : 1 }, { ...wo, r: sichtweite(w, q, 'schleicht', o), art: 'sicht-nah', gilt: leise ? 1 : 0 });
    if (q.arg > 0 || q.jagd) B.zeichen.push({ id: P[0].id, z: q.jagd || q.halt ? 'horcht' : 'knapp', wert: q.jagd ? 1 : q.arg / 100, stufe: q.jagd ? 'knapp' : argwohnStufe(q.arg) });
  }
  const J = gejagt(w);
  for (const u of aussen) {
    let rand = J.has(u.id) ? -1 : 99;
    for (const q of g.streife) { const A = auge(w, q); if (A && !schlaeft(w, q)) rand = Math.min(rand, weit(A, u) - sichtAuf(w, q, u)); }
    const imWeg = !u.path && zumRundgang(w, u.x, u.z) < 2; // liegt genau dort, wo gleich eine Streife geht
    const z = rand < 0 ? 'gesehen' : imWeg ? 'knapp' : !u.path ? 'liegt' : rand < SICHT.knapp ? 'knapp' : '';
    if (z) B.zeichen.push({ id: u.id, z });
  }
  if (g.wache && !g.wache.sah) { const [u] = lebt(w, g.wache.ids); if (u) B.wege.push({ pts: [[u.x, u.z], [...TOR2]], art: 'feind', n: 'Sieht nach der Glocke' }); }
}

export function abrechnung(w) {
  const g = S(w), b = w.flags.buch, L = [`Item Prußen, die nachsehen kamen und liegen blieben: ${g.tot}.`, b['kap2.kessel'] === 'überfallen' ? `Item ein Kessel${g.kesselGut ? ', erbeutet. Es war nichts mehr darin' : ', nicht bekommen'}.` : 'Item ein Kessel, vorbeigetragen. Es roch nach Fleisch. Darüber wurde nicht gesprochen.'];
  L.push(`Item Gebetszeiten in der Nacht, richtig geläutet: ${g.recht || 0}. Zu spät: ${g.z.zuspaet}. Von Streifen entdeckt: ${g.z.geweckt} Mal.`); if (b['kap2.verwundete']) L.push(b['kap2.verwundete'] === 'getragen' ? 'Item vier Verwundete, getragen.' + (g.litterEscaped == null ? '' : ` Davon bis zum Waldrand gebracht: ${g.litterEscaped}.`) : 'Item vier Verwundete, dagelassen, beim Alten. Sie wurden mit ihm erschlagen. Der Chronist erwähnt sie nicht. Sie haben es selbst vorgeschlagen. Das macht es nicht besser.');
  L.push(['koenigsberg', 'elbing'].map(k => `Item nach ${WEG2[k].n}: den Waldrand erreicht ${g.da[k]}${g.da[k + '_an'] === undefined ? '' : `, angekommen ${g.da[k + '_an']}`}.`).join(' ')); if (g.reihe) L.push(`Item Schläge der Glocke nach dem Abzug: ${g.reihe.n}. ${g.leer ? 'Sie standen schon in der Nacht im Hof' : 'Danach kamen sie herein'} und erschlugen den Alten. Der Chronist nennt ihn einen Bruder, blind, bejahrt. Einen Namen nennt er nicht.`); L.push('Item Besatzung laut Chronik: vierhundert. Belagerer: dreizehnhundert. Wir haben weniger gezählt. Item der Tag: von uns eingetragen, der Chronist wusste nur noch, dass es das vierte Jahr war.'); L.push('Item dreißig Geiseln, Söhne der Belagerer, von uns vor dem Tor gehängt. Das war vorher. Es gehört trotzdem auf diese Seite.'); return L;
}
