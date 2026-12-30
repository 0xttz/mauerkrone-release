// Befehle befolgen: Regeln für Fähnlein, die der Spieler selbst führt, damit keines trotz Befehl herumsteht. Schalter und Zahlen: js/data/befolgen.js. Aufgerufen aus js/sim/verband.js. Kein Zufall, nichts Eigenes gespeichert.
import { BEFOLGEN as B } from '../data/befolgen.js';
import { ANKUNFT as ANK } from '../data/ankunft.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';
import { trained } from '../data/drill.js';
import { hyp } from './unit.js';
import { setAnim } from './move.js';
import { zuordnen } from './ankunft.js';
import { feldschlacht, leute, platz, glieder, phase, ruestung, vorhut } from './verband.js';

// Führt der Spieler dieses Fähnlein selbst? Nicht der Gegner, nicht der Angreifer der Sturm-Partie, nicht das Heer unter dem Hauptmann
// regel: Name in BEFOLGEN. In der Feldschlacht gelten nur die Regeln, die in BEFOLGEN.feld stehen (1 = alle, 0 = keine), dort soll die Schlachtreihe zusammenbleiben
const imFeld = (w, regel) => !feldschlacht(w) || B.feld === 1 || (!!B.feld && B.feld.includes(regel));
export function selbst(w, V, regel) {
  if (!w.pl[V.pl] || w.pl[V.pl].ai || w.flags.lauf?.von === V.pl || !imFeld(w, regel)) return false;
  const H = w.flags.heer; return !(H && H.von === V.pl && H.st !== 'frei' && V.ids.some(id => !H.frei?.includes(id)));
}
// Angriff mit dem ganzen Heer: Schützen auf der Mauer mit einem Feind in Schussweite bleiben oben (WACHT). Gibt die übrigen zurück
export function wacht(w, c, us, feedback) {
  const O = c.up || c.q || c.heer || !(c.o === 'att' || c.o === 'amove' || (c.o === 'move' && inDenHof(w, c.pl, c.x, c.z))) ? [] : bleibtOben(w, c.pl, us);
  if (!O.length) return us;
  const S = new Set(O), je = new Map(); for (const u of us) if (u.vb && !S.has(u)) je.set(u.vb, 1);
  for (const u of O) if (u.vb && je.has(u.vb)) { // wer mit Leuten am Boden in einem Fähnlein steht, tritt aus und schießt weiter. Ein Fähnlein, das ganz oben steht, bleibt eines
    const V = w.vb.find(v => v.id === u.vb); if (V) { V.n0--; V.hp0 -= u.mhp; V.neu ||= 1; if (V.feuer === 0) u.holdShots = true; } u.vb = 0; u.vs = -1; u.vf = 0; u.hx = u.x; u.hz = u.z; u.hu = u.up;
  }
  feedback.why = obenText(O.length);
  return us.filter(u => !S.has(u));
}
// Ist das ein Rückruf in den eigenen Hof? Meist sagt es der geschlossene Mauerring. Klafft eine Bresche, zählt die Nähe zum eigenen Bergfried, denn gerade dann werden die Schützen oben gebraucht. Ein Klick auf ein Haus meint den Platz davor
export function inDenHof(w, pl, x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false; let i = w.idx(x, z); if (w.nav.solid[i]) { const n = w.nav.nearest(x, z, pl, -1, 6); if (n >= 0) i = n % w.nav.S; }
  const k = w.pl[pl]?.keep && w.bld(w.pl[pl].keep); if (w.pl.some(q => q.keep && w.foe(pl, q.id) && w.bld(q.keep) && hyp(x - w.bld(q.keep).cx, z - w.bld(q.keep).cz) < (k ? hyp(x - k.cx, z - k.cz) : 40))) return false; // der Hof des Gegners ist nicht der eigene
  if (w.nav.inner(i)) return true; return !!k && hyp(x - k.cx, z - k.cz) < B.HOF && w.units.some(u => u.pl === pl && u.mil && u.up && u.hp > 0 && hyp(u.x - k.cx, u.z - k.cz) > hyp(x - k.cx, z - k.cz));
}
export const obenText = n => (n > 1 ? `${n} Schützen bleiben auf der Mauer und schießen.` : 'Ein Schütze bleibt auf der Mauer und schießt.');
// Wer aus dieser Auswahl bliebe oben? Leer, wenn niemand vom Boden dabei ist
export function bleibtOben(w, pl, us) {
  if (!B.WACHT || !w.pl?.[pl] || w.pl[pl].ai || w.flags.lauf?.von === pl || !us.some(u => !u.up)) return [];
  return us.filter(u => { const r = u.up && !u.crew ? (u.sc ? trained(u.u, u.sc, u.gr) : UNITS[u.u]).rng : 0; return r > 0 && w.units.some(e => e.hp > 0 && !e.rm && e.mil && !e.up && hyp(e.x - u.x, e.z - u.z) <= r && w.foe(pl, e.pl)); });
}
// Beide warten aufeinander: Darf V an N vorbei?
// Und steht der Vordermann selbst fest, hat das Warten nach VORTRITT Takten ein Ende. V.ws = [seit, zuletzt gefragt]
export function vortritt(w, V, N) {
  if (!B.VORTRITT || V.pl !== N.pl || !selbst(w, V, 'VORTRITT')) return false; if (V.st === 2 && N.st === 2 && V.id < N.id) return true;
  if (V.ph !== 'marsch') return false; if (!V.ws || w.t - V.ws[1] > 10) V.ws = [w.t, w.t]; else V.ws[1] = w.t; return w.t - V.ws[0] > B.VORTRITT;
}
// Vor uns ringen eigene Leute: Fußvolk im Angriff geht mit hinein, statt dahinter zu warten. Reiter ritten die eigene Linie nieder, sie suchen sich eine Lücke (cavalryOpening). Wer marschiert oder zurückgeht, drängt nicht in ihr Gefecht
export const dazu = (w, V) => !!B.DAZU && V.st === 1 && V.g === 'fuss' && (V.bef === 'vor' || V.bef === 'sturm') && selbst(w, V, 'DAZU');
// Marsch mit Angriffsbefehl auf einen Ort: Stellt sich uns der Feind bei (V.fx, V.fz) in den Weg, oder steht er nur irgendwo in Sicht?
export function stelltSich(w, V) {
  if (V.stumm) return false; if (B.STUMM && V.rw > 0 && (!V.err || V.stw || V.fd < B.STUMM.dicht) && !V.ziel && !V.zg && V.fd < V.rw - 1 && selbst(w, V, 'STUMM') && hinterMauer(w, V)) return false; // Schützen auf Schussweite vor einer Mauer: Näher heran wird die Schussbahn nicht freier. Sonst wechselten sie jede Sekunde zwischen Marsch und Stand und kamen nicht vom Fleck
  const A = B.ABLENKEN; if (A && V.hier && !V.ziel && !V.zg && V.bef === 'vor' && !(V.rw > 0 && V.hier[2]) && selbst(w, V, 'ABLENKEN')) return (V.hier[2] || hyp(V.fx - V.hier[0], V.fz - V.hier[1]) < A.ort || hyp(V.fx - V.x, V.fz - V.z) < A.nah) && zuFuss(w, V, V.hier[2] ? Infinity : hyp(V.fx - V.x, V.fz - V.z)); // angekommen: den Ort halten. Im Sturm geht es auf jeden Feind weiter, zu dem ein Weg ohne Leiter führt, auch auf Umwegen
  if (!A || !V.hier || !V.ziel || V.zg || !selbst(w, V, 'ABLENKEN')) return true;
  if (V.rw > 0) return !(B.STUMM && (V.fx - V.x) * (V.zx - V.x) + (V.fz - V.z) * (V.zz - V.z) <= 0 && hinterMauer(w, V)); // Schützen gehen jedem nach, außer der Weg führt von ihm weg und er steht hinter der Mauer
  const dx = V.fx - V.x, dz = V.fz - V.z, d = hyp(dx, dz), l = hyp(V.zx - V.x, V.zz - V.z) || 1, sx = (V.zx - V.x) / l, sz = (V.zz - V.z) / l, vor = dx * sx + dz * sz;
  if (d > A.nah && hyp(V.fx - V.zx, V.fz - V.zz) > A.ziel && !(vor > 0 && vor < Math.min(A.voraus, l) && Math.abs(dx * sz - dz * sx) < A.quer)) return false;
  return zuFuss(w, V, d);
}
// Fußweg zum Feind nicht viel länger als die Luftlinie d (Infinity = egal wie lang) und ohne Leiter? V.fw merkt sich die Antwort [von, nach, ja, egal], bis sich eine der beiden Kacheln ändert
function zuFuss(w, V, d) {
  const a = w.idx(V.x, V.z), b = w.idx(V.fx, V.fz), egal = d === Infinity ? 1 : 0; if (a === b || w.nav.clear(a, b, V.pl, Infinity)) return true;
  if (V.fw && V.fw[0] === a && V.fw[1] === b && V.fw[3] === egal) return !!V.fw[2];
  const p = w.nav.find(a, b, V.pl, egal ? {} : { max: 600 }); if (p === undefined) return !!V.fw?.[2]; const ja = !!p && kurz(w, V, p, d); V.fw = [a, b, ja ? 1 : 0, egal]; return ja;
}
// Steht fest, dass kein kurzer Fußweg zum nächsten Feind führt? Er schießt über die Mauer, stellt sich aber nicht
function hinterMauer(w, V) { return !zuFuss(w, V, hyp(V.fx - V.x, V.fz - V.z)) && !!V.fw && V.fw[0] === w.idx(V.x, V.z) && V.fw[1] === w.idx(V.fx, V.fz); }
function kurz(w, V, p, d) {
  const N = w.N; let x = V.x, z = V.z, s = 0; for (const n of p) { if (n >= w.nav.S) return false; const X = n % N + 0.5, Z = Math.floor(n / N) + 0.5; s += hyp(X - x, Z - z); x = X; z = Z; }
  return s <= d * B.ABLENKEN.umweg + B.ABLENKEN.plus;
}
// Der Feind, dem das Fähnlein entgegenging, ist verschwunden: zurück an den befohlenen Ort (BEFOLGEN.HEIM)
export function anDenOrt(w, V) {
  const H = B.HEIM; return !!H && !!V.hier && V.bef === 'vor' && !(V.rw > 0) && V.fd >= 99 && !V.ziel && !V.zg && !V.hin && !V.wart && !V.q.length && (w.t + V.id) % 20 === 0 && w.t - V.pt > H.nach && hyp(V.hier[0] - V.x, V.hier[1] - V.z) > H.ab && selbst(w, V, 'HEIM');
}
// Der Mann zeigt noch Schritte, kommt aber nicht mehr vom Fleck
export const tritt = (w, V, u) => !!B.TRITT && w.t - u.vt > B.TRITT.takte && selbst(w, V, 'TRITT');
// Ein neuer Befehl ist da: Beim ersten Schritt darf die Front kehrtmachen
export function frisch(w, V) {
  if (V.fass) V.fass = undefined;
  if (B.ABLENKEN && V.ziel && (V.bef === 'vor' || V.bef === 'sturm') && !V.zg && selbst(w, V, 'ABLENKEN')) V.hier = w._in ? [V.zx, V.zz, 1] : [V.zx, V.zz]; else if (V.hier) V.hier = undefined; // V.hier: der befohlene Ort, siehe stelltSich. Die 1 steht nach dem Sturm auf eine Mauer (Folgebefehl im Takt): Drinnen geht es auf den nächsten Feind in Sicht weiter
  if ((B.WILLE || (V.zg && feldschlacht(w))) && !w._in && (V.bef === 'vor' || V.bef === 'sturm') && !w.pl[V.pl]?.ai && w.flags.lauf?.von !== V.pl) V.wille = 1; else if (V.wille && !w._in) V.wille = undefined; // siehe BEFOLGEN.WILLE; ein gezielter Angriffsbefehl gilt immer
  if (B.KEHRT && V.ziel && !V.fest && selbst(w, V, 'KEHRT')) V.kehr = 1; else if (V.kehr) V.kehr = undefined;
}
// Kreuzt der Marschweg den eines eigenen Fähnleins, das ganz in der Nähe steht oder zieht? Dann gilt in der Feldschlacht die Vorfahrt mit Ausschwenken (passInFront in verband.js). Machten beide auf der Stelle kehrt, gingen die Reihen mitten durcheinander
function kreuzt(w, V) {
  if (!feldschlacht(w)) return null; const seite = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  return w.vb.find(N => N !== V && N.pl === V.pl && !!N.ziel && N.ph === 'marsch' && !N.oben && hyp(N.x - V.x, N.z - V.z) < B.KEHRT.kreuz &&
    seite(V.x, V.z, V.zx, V.zz, N.x, N.z) * seite(V.x, V.z, V.zx, V.zz, N.zx, N.zz) < 0 && seite(N.x, N.z, N.zx, N.zz, V.x, V.z) * seite(N.x, N.z, N.zx, N.zz, V.zx, V.zz) < 0);
}
// Kehrt: Liegt der Weg schräg zur Front oder hinter ihr, schwenkt nicht die ganze Reihe um ihren Anker (vier Sekunden, in denen niemand vorankommt), sondern jeder Mann dreht sich um und nimmt per Minimaldistanz-Zuordnung den nächsten Platz der neuen Front
export function kehrt(w, V, yaw) {
  if (V.kehr === 2) return false; if (feldschlacht(w) && (V.bef === 'vor' || V.bef === 'sturm') && (B.KEHRT.angriff === 0 || (B.KEHRT.angriff === 2 && !V.kehr) || (B.KEHRT.angriff === 3 && V.kehr))) { if (V.kehr) V.kehr = undefined; return false; } const neu = V.kehr; if (neu) V.kehr = undefined; if (!B.KEHRT || V.fest || V.opening || V.ank || V.ph === 'gedraenge' || V.oben) return false; // opening: Reiter umreiten gerade ein Gefecht durch eine Lücke
  const d = Math.abs(Math.atan2(Math.sin(yaw - V.yaw), Math.cos(yaw - V.yaw))) * 180 / Math.PI; if (d < (neu && V.g !== 'reiter' ? B.KEHRT.neu : B.KEHRT.sonst) || !selbst(w, V, 'KEHRT')) return false; const N = kreuzt(w, V); if (N) { V.kehr = N.kehr = 2; return false; } // für beide, bis zum nächsten Befehl
  const L = leute(w, V).filter(u => !u.o && !u.up && u.vs >= 0); if (!L.length || L.length < V.n) return false; // sind einzelne abkommandiert, bleibt es beim Schwenk
  const s = Math.sin(yaw), c = Math.cos(yaw);
  if (d >= 60) {
    const tief = (glieder(V.n, V.We) - 1) * V.gl / 2; let x = 0, z = 0; for (const u of L) { x += u.x; z += u.z; } x = x / L.length + s * tief; z = z / L.length + c * tief;
    if (w.inside(x, z, 1) && w.nav.pass(w.idx(x, z), V.pl) && w.nav.clear(w.idx(V.x, V.z), w.idx(x, z), V.pl, Infinity)) { if (hyp(x - V.x, z - V.z) > 1.5) V.weg = null; V.x = x; V.z = z; }
  }
  V.yaw = yaw; const S = L.map(u => u.vs).sort((a, b) => a - b), G = { x: V.x, z: V.z, yaw, We: V.We, ab: V.ab, gl: V.gl }, P = S.map(k => platz(G, k, [0, 0]));
  const ruest = !!(B.KEHRT.ruestung && neu && (V.bef === 'vor' || V.bef === 'sturm')), r0 = ruest ? L.map(ruestung) : null, hoch = ruest ? Math.max(...r0) : 0;
  const K = L.map((u, i) => S.map((k, j) => (P[j][0] - u.x) ** 2 + (P[j][1] - u.z) ** 2 + (ruest ? ANK.ruestung * Math.floor(k / V.We) * (hoch - r0[i]) : 0)));
  zuordnen(K).forEach((j, i) => { L[i].vs = S[j]; }); return true;
}
// Vorrücken auf einen fernen Ort: Wie beim einfachen Marsch (EILMARSCH) geht jeder seinen eigenen Weg zum Platz seines Fähnleins und stellt unterwegs, wer ihm begegnet. Am Ziel steht das Fähnlein wieder im Glied
export const schwarm = (w, c, Vs) => !!B.SCHWARM && c.o === 'amove' && !c.heer && !c.up && c.dir === undefined && Vs.length > 0 && Vs.every(V => V.g !== 'reiter' && selbst(w, V, 'SCHWARM')); // Reiter reiten im Glied an, locker verlören sie den Aufprall
// Wer hält oder am befohlenen Ort steht, dreht die Front nicht nach einem Feind, zu dem kein Weg führt. Mitten im Sturm schon: Dort geht es gleich weiter
export const abgewandt = (w, V) => !!B.ABGEWANDT && !V.err && !(V.rw > 0) && !V.stw && (V.bef === 'halten' || V.bef === 'zurueck' || (!!V.hier && !V.hier[2])) && selbst(w, V, 'ABGEWANDT');
// Geordnet zurück, aber der Weg führt nur über Leitern: einzeln hinüber wie beim Marsch, statt den Befehl fallen zu lassen
export function rueckUeber(w, V) {
  if (!B.RUECK_UEBER || V.bef !== 'zurueck' || !V.ziel || !selbst(w, V, 'RUECK_UEBER')) return false; const x = V.zx, z = V.zz; V.bef = 'halten'; V.ziel = 0; V.zx = V.x; V.zz = V.z; phase(w, V, 'steht', 1);
  w.cmd({ t: 'order', pl: V.pl, ids: V.ids.slice(), o: 'move', x, z }); return true;
}
// Steht der Feind (fx, fz) auf der Seite, auf die es geht, oder schon dicht heran?
const davor = (V, fx, fz, x, z) => { const a = fx - V.x, b = fz - V.z, d = hyp(a, b), l = hyp(x - V.x, z - V.z) || 1; return d < B.SCHWARM.leib || a * (x - V.x) + b * (z - V.z) > d * l * 0.5; };
// Wer rückt trotzdem im Glied vor? Schützen, und wer den Feind schon vor sich hat: Als geschlossenes Fähnlein ist er schneller am Mann. Wer nur hinter ihm steht, zählt nicht
export const imTritt = (w, V, x, z) => V.rw > 0 || V.g === 'schuetzen' || w.near(V.x, V.z, B.SCHWARM.frei, V.pl).some(q => q.mil && q.hp > 0 && !q.up && !q.under && !q.inside && w.foe(V.pl, q.pl) && hyp(q.x - V.x, q.z - V.z) < B.SCHWARM.frei && davor(V, q.x, q.z, x, z) && w.nav.reach(w.idx(V.x, V.z), w.idx(q.x, q.z), V.pl));
// Der lockere Haufen läuft nur (Befehl move an jeden). Stellt sich ihm ein Feind, den er erreicht, vor der Mitte oder dicht vor einem Einzelnen, fasst das Fähnlein wieder Tritt und kämpft als eines:
// Einzeln standen die Hinteren hinter ihren Kameraden an, statt sich um den Feind zu legen
export function fassen(w, V) {
  if (!B.SCHWARM || !V.eil || !V.hier || V.bef !== 'vor' || V.nah > T.SICHT || !selbst(w, V, 'SCHWARM')) return false;
  if (V.err && V.fd < B.SCHWARM.fassen && davor(V, V.fx, V.fz, V.eil[0], V.eil[1]) && zuFuss(w, V, hyp(V.fx - V.x, V.fz - V.z))) return true;
  return V.ids.some(id => { const u = w.unit(id); return u && u.hp > 0 && !u.up && w.near(u.x, u.z, B.SCHWARM.leib).some(q => q.mil && q.hp > 0 && !q.up && !q.under && !q.inside && w.foe(V.pl, q.pl) && w.nav.clear(w.idx(u.x, u.z), w.idx(q.x, q.z), V.pl, Infinity)); });
}
// Hat sich der Feind verzogen oder ist er gefallen, bevor das Fähnlein am Ort ist, läuft es dorthin wieder locker weiter
export function locker(w, V) {
  if (!V.hier || !V.ziel || V.bef !== 'vor' || V.q.length || V.hin || V.zg) { V.fass = undefined; return false; }
  if (V.ph !== 'marsch' || w.t - V.pt < B.SCHWARM.pause || w.t - V.kt < T.LOESEN || (V.err && V.nah < B.SCHWARM.frei + 2)) return false;
  V.fass = undefined; const [vx, vz] = vorhut(w, V, Math.atan2(V.hier[0] - V.mx, V.hier[1] - V.mz)); if (hyp(V.hier[0] - vx, V.hier[1] - vz) <= T.EILMARSCH.ab) return false;
  V.x = vx; V.z = vz; return !!w.cmd({ t: 'order', pl: V.pl, ids: V.ids.slice(), o: 'amove', x: V.hier[0], z: V.hier[1] }).ok; // Entfernung und Wege zählen ab der Vorhut
}
// Liegt die eine Kachel im geschlossenen Mauerring und die andere davor? Der freie Platz neben den Kameraden soll nicht durch die Bresche hinaus vor die Mauer führen
export const andereSeite = (w, a, b) => !!B.SEITE && !!w.nav.inner(a) !== !!w.nav.inner(b);
// Vor der fremden Burg fehlt der Weg hinein, im eigenen Hof der hinaus
const hinaus = (w, V) => inDenHof(w, V.pl, V.mx, V.mz) && !(V.hin && inDenHof(w, V.pl, V.hin[0], V.hin[1])); // liegt das Ziel selbst im Hof, etwa im inneren Ring, geht es hinein
const wartetauf = (w, V) => [hinaus(w, V) ? 'Wartet auf einen Weg hinaus' : 'Wartet auf einen Weg hinein', 'Wartet'];
// Steht ein Fähnlein trotz Angriffsbefehl, liest der Spieler auf der Karte, warum. → [lang, kurz] oder null
export function hindernis(w, V) {
  if (V.ph !== 'steht' || V.ziel || V.oben || (V.bef !== 'vor' && V.bef !== 'sturm') || !selbst(w, V, 'GRUND')) return null;
  if (V.ids.filter(id => w.unit(id)?.o).length * 2 > V.n) return !V.hin ? null : V.rw > 0 ? wartetauf(w, V) : V.ids.some(id => { const u = w.unit(id); return u && (u.tg || u.lk || u.cl || u.up || ['wall', 'bld', 'att', 'ladder'].includes(u.o?.k)); }) ? (hinaus(w, V) ? ['Will hinaus zum Feind', 'Ausfall'] : ['Kämpft sich durch', 'Durchbruch']) : null; // jeder für sich gegen Mauer, Tor und Leiter. Schützen und wer nur ansteht, kämpfen sich nicht durch
  if (V.nah < T.SICHT && !V.wille && V.n < V.n0 * T.ZERSCHLAGEN) return ['Zu wenige zum Angriff', 'Zu wenige'];
  if (V.rw > 0 && V.hin) return wartetauf(w, V);
  if (V.rw > 0) return V.nah < T.SICHT && w.t - V.pt > B.STUMM.nach && !V.hier && !V.ids.some(id => w.unit(id)?.tg) ? ['Keine freie Schussbahn', 'Kein Schuss'] : null;
  if (V.err || (V.bef === 'vor' && V.hier)) return null; // wer angekommen ist, hält den Ort
  return V.nah < T.SICHT ? ['Kein Weg zum Feind', 'Kein Weg'] : V.bef === 'sturm' ? ['Kein Feind in Sicht', 'Kein Feind'] : null;
}
// Schützen halten auf dem Weg zum befohlenen Ort an, um zu schießen. Hat seit drei Sekunden keiner ein Ziel (der Feind steht hinter der Mauer), gehen sie weiter. V.zt: zuletzt hatte einer ein Ziel, V.stumm: bis dahin halten sie nicht wieder an. Nur mit einem Ort, den der Spieler befohlen hat: Im Sturm auf den nächsten Feind (V.stw) bleiben sie auf Schussweite, statt unter die Mauer zu laufen
export function stumm(w, V) {
  if (V.stumm && V.stumm <= w.t) V.stumm = undefined;
  if (!B.STUMM || !(V.rw > 0) || !V.ziel || V.zg || V.hin || V.stw || (V.bef !== 'vor' && V.bef !== 'sturm') || !selbst(w, V, 'STUMM')) { if (V.zt) V.zt = undefined; if (V.stumm) V.stumm = undefined; return false; }
  if (V.stumm) return true; if (V.ph !== 'steht') { if (V.zt) V.zt = undefined; return false; }
  const satt = w.t - V.pt > B.STUMM.hoechst && hinterMauer(w, V); // der Schusswechsel über die Mauer nimmt kein Ende
  if (!satt && V.ids.some(id => { const u = w.unit(id); return u && u.tg && !u.o; })) { V.zt = w.t; return false; }
  if (!satt && w.t - Math.max(V.zt || 0, V.pt) <= B.STUMM.nach) return false; V.zt = undefined; V.stumm = w.t + B.STUMM.gehen; return true;
}
// „Stürmen“ auf einen Ort: Wer zum Schießen anhält, vergisst den Ort nicht
export const zumOrt = (w, V) => !!B.STUMM && V.bef === 'sturm' && !!V.hier && selbst(w, V, 'STUMM');
// Angriff auf ein Haus hinter der Mauer: Ist die Bresche geschlagen und die Hälfte hat den Auftrag noch, geht jeder hindurch ans Haus. Sonst rief das Fähnlein alle ins Glied zurück, zog vor die Tür und ließ das Haus stehen
export const amWerk = (w, V) => !!B.AM_WERK && selbst(w, V, 'AM_WERK') && V.ids.filter(id => w.unit(id)?.o?.k === 'bld').length * 2 >= V.n;
// Schützen, die auf dem Weg zum Ort einem Feind entgegengehen, zu dem kein Weg führt, lassen von ihm ab und gehen weiter. Sonst galt der ganze Marsch als versperrt, und der Befehl war vergessen
export function ablassen(w, V) { if (!B.STUMM || !(V.rw > 0) || !V.ziel || V.zg || V.hin || V.stw || !selbst(w, V, 'STUMM')) return false; V.stumm = w.t + B.STUMM.gehen; return true; }
// Eilmarsch: Wer als Erster ankommt, wartet dort. Hat einer im Gedränge aufgegeben, geht er weiter zum Ziel. Bisher galt für beide der Platz neben dem Anker, der noch in der Mitte der Nachzügler lag:
// Die Ersten liefen zurück, den anderen entgegen, und verstopften Tor und Bresche
export function voraus(w, V, u, P) {
  if (!B.VORAUS || !selbst(w, V, 'VORAUS')) return false; const [x, z] = V.eil;
  if (hyp(u.x - x, u.z - z) < T.EILMARSCH.nah + 2) { P[0] = u.x; P[1] = u.z; } else { P[0] = x; P[1] = z; } return true;
}
// Die Hälfte steht am Ziel, aber Nachzügler halten die Mitte weit zurück: Der Anker gehört trotzdem an den befohlenen Platz, wenn ein Weg ohne Leiter hinführt. Sonst blieb er liegen, wo die Mitte gerade war, und zog die Ersten wieder zurück
export function nachziehen(w, V) {
  if (!B.VORAUS || !selbst(w, V, 'VORAUS') || hyp(V.mx - V.eil[0], V.mz - V.eil[1]) > 2 * T.EILMARSCH.nah) return false;
  const a = w.nav.nearest(V.mx, V.mz, V.pl, -1, 3), p = a < 0 ? null : w.nav.find(a, w.idx(V.eil[0], V.eil[1]), V.pl); return !!p && !p.some(n => n >= w.nav.S);
}
// Der Pfeil kommt von der Mauer herab auf einen, der unten steht: Er bindet das Fähnlein nicht
export const vonOben = (w, V, u, a) => !!B.VON_OBEN && !!a.up && !u.up && !u.lk && !u.cl && !!UNITS[a.u]?.rng && selbst(w, V, 'VON_OBEN');
// Der Sturm geht auf einen Feind bei (x, z), der gleich hinter einer Mauer steht, vielleicht auf der Treppe zum Wehrgang: Führt zu keiner freien Kachel dort ein Weg, nennt das hier das Mauerstück davor und den Fleck dahinter. → { w: [Kachel], x, z } oder null
export function mauerDavor(w, V, x, z) {
  if (!B.DAHINTER || V.rw > 0 || !w.inside(x, z, 2) || !selbst(w, V, 'DAHINTER')) return null; const i = w.idx(x, z), a = w.nav.nearest(V.x, V.z, V.pl, -1, 3), N = w.N; if (a < 0) return null;
  let b = -1; for (const j of w.nav.solid[i] ? [i + 1, i - 1, i + N, i - N] : [i]) if (!w.nav.solid[j]) { if (w.nav.reach(a, j, V.pl, true)) return null; if (b < 0) b = j; } if (b < 0) return null;
  const X = b % N + 0.5, Z = Math.floor(b / N) + 0.5, n = Math.ceil(hyp(X - V.x, Z - V.z) * 4);
  for (let k = 1; k < n; k++) { const j = w.idx(V.x + (X - V.x) * k / n, V.z + (Z - V.z) * k / n); if (w.wk[j] && !w.friend(w.wown[j], V.pl)) return { w: [j % N, Math.floor(j / N)], x: X, z: Z }; } return null;
}
