// Werkstätten: was auf Tisch, Schragen, Amboss und Regal liegt, während keiner es in der Hand hat. Aufbau und Regeln wie in werkstueck.js, die Ketten stehen in js/data/gewerke-handwerk.js.
// Lasten zeichnet Z.last(): dasselbe Netz an derselben Stelle wie in den Händen, darum springt beim Absetzen und Aufheben nichts. Einzelne Stücke zeichnet Z.ding() (figures/dinge.js).
import { lage, clip, begonnen, teil, nebenarbeit } from './werkstueck.js';
import { kurbelwinkel } from './figures/arbeit-griff.js';
import { BLATT } from './figures/props.js';
import { BROT } from './figures/dinge.js';
import { gewerkVon, abgestellt, amWerk, amPlatz, nebenbei } from '../sim/gewerk.js';
import * as THREE from '../../lib/three.webgpu.js';
import { LAY, lin } from './kit.js';
import { BACKHAUS, MUEHLE, BRAUHAUS, KELTER, BOGNER } from '../data/gewerke-handwerk.js';

const { min, max, floor, sin, PI } = Math; export const klemm = t => max(0, min(1, t)), weich = t => { t = klemm(t); return t * t * (3 - 2 * t); };
// Liegt, was in Schritt i abgesetzt und in Schritt j wieder aufgenommen wird, gerade an seinem Platz?
export const hat = L => !!L.u?.carry, abgelegt = (L, i) => L.i > i || (L.i === i && L.los && !hat(L)), nochDa = (L, j) => L.i < j || (L.i === j && !hat(L)), liegt = (L, i, j) => !!L.u && abgelegt(L, i) && nochDa(L, j);
const phase = L => (L.los ? L.lauf / (clip(L.s.a).dur * 10) % 1 : 0); // 0 bis 1 in der laufenden Schleife
// Ein Stück geht im Bogen von a nach b, f von 0 bis 1
const wurf = (a, b, f, hoch = 0.07) => { const k = weich(f); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + hoch * sin(PI * k), a[2] + (b[2] - a[2]) * k]; };

// ---------- Backhaus ----------
// Schritte: 0 Sack · 1 Mehl · 2 Kneten · 3 Glut · 4 Formen · 5 6 Brett zum Schragen · 7 Einschießen · 8 9 kühles Brot von A nach B · 10 Warten · 11 Ausbacken · 12 13 warmes Brot nach A · 14 Klopfen · 15 kühles Brot nehmen
const TEIGE = 8, BROTE = 7, VORN = 0.333; // so viele Teiglinge trägt ein Brett, so viele Brote sind es fertig (LOADS.bread), so weit vor ihm liegt die Mitte des Bretts
// Vom Bäcker am Ofen aus: der n-te von zahl Laiben auf dem Blatt des Schiebers, der i-te Teigling und das i-te Brot auf dem Brett links von ihm, wohin er zum Absetzen blickte
const aufBlatt = (zahl, n) => { const [x, z] = BLATT[max(1, min(4, zahl))][n % 4]; return [-0.045 + x, 0.505, 0.55 + z]; }, reihe8 = i => [-0.102 + (i % 4) * 0.068, i < 4 ? -0.042 : 0.042], teigPlatz = i => { const [x, z] = reihe8(i); return [VORN + z, 0.43, -x]; }, brotPlatz = i => { const [x, y, z] = BROT[i]; return [VORN + z, 0.40 + y, -x]; };
const VORM = [0, 0.327, 0.29];
const bakery = {
  antrieb: () => 0,
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), { i, h, N, seit } = L, u = L.u, ph = phase(L), da = !!u;
    // Der Sack wird beim Aufschütten leer und sinkt zusammen. Der leere bleibt liegen, der nächste kommt darauf
    const leer = da && abgelegt(L, 0) ? (i < 1 ? 0 : i === 1 ? (h - 1 + klemm(seit / 3)) / N : 1) : 1; Z.platz(P.sack); Z.y -= 0.105 * klemm(leer); Z.last('flour');
    // Aus dem Mehlhaufen wird der Teigballen, er geht auf, daraus werden die Laibe
    Z.platz(P.knet); const y = VORM[1], z = P.knet[0] - BACKHAUS.haufen[0]; if (da) {
      const form = i === 4 ? (h - 1 + klemm(seit / 2)) / N : i < 4 ? 0 : 1, nass = i === 2 ? weich((L.t / max(1, L.n)) * 3) : i > 2 ? 1 : 0, mehl = i === 1 ? (h ? (h - 1 + klemm(seit / 3)) / N : 0) : i === 2 ? 1 - 0.75 * nass : 0;
      if (mehl > 0.02) Z.ding('mehlhaufen', 0, y, z, 0.4, (0.35 + 0.65 * Math.cbrt(mehl)) * (i === 2 && nass >= 1 ? 0.001 : 1)); if (nass > 0.02 && form < 0.99) Z.ding('teigballen', 0, y, z, 0.2 + 0.05 * h, (0.45 + 0.50 * nass + (i === 3 ? 0.08 * L.t / L.n : i > 3 ? 0.08 : 0)) * Math.cbrt(1 - 0.97 * klemm(form)));
      if (i === 1 && Z.neu('mehl', h) && h) { const [X, Y, ZZ] = Z.welt(0, y + 0.05, z); Z.E.push({ kind: 'dustwork', werk: 'bakery', x: X, y: Y, z: ZZ }); } else if (i !== 1) Z.neu('mehl', 0);
    }
    // Brettstapel auf dem Tisch. Auf das oberste kommen die Laibe, einer nach dem anderen
    Z.platz(P.brett); let n = 0; if (i === 4 && da) { n = teil(TEIGE, N, h); const fertig = seit < 2.6 ? teil(TEIGE, N, h - 1) : n; if (fertig < n) { Z.platz(P.mitte); for (let k = fertig; k < n; k++) { const q = reihe8(k), [x, yy, zz] = wurf([P.mitte[1] - BACKHAUS.haufen[1] > 0 ? -(P.mitte[1] - BACKHAUS.haufen[1]) : 0, y + 0.03, P.mitte[0] - BACKHAUS.haufen[0]], [P.brett[1] - P.mitte[1] + q[0], y + 0.012, 0.333 + q[1]], seit / 2.6 - 0.12 * (k - fertig)); Z.ding('teigling', x, yy, zz); } Z.platz(P.brett); } n = fertig; } else if (i === 5 && da && !hat(L)) n = TEIGE;
    Z.last(n >= TEIGE ? 'teig' : n ? 'teig' + n : 'brett', 0.35); if (n) { Z.y -= 0.012; Z.last('brett', 0.35); }
    // Schragen: das Teigbrett leert sich, dann füllt es sich mit Brot
    if (da && abgelegt(L, 6) && nochDa(L, 12)) {
      let teig = i < 7 ? TEIGE : 0, brot = i > 11 ? BROTE : 0; const k = begonnen(L); Z.platz(P.ofen); // Jeder Stoß nimmt so viele vom Brett, wie auf dem Schieber liegen (imGriff in werkstueck.js), jeder Zug bringt so viele zurück
      if (i === 7) { const von = teil(TEIGE, N, k), n = von - (L.los ? teil(TEIGE, N, k - 1) : von); teig = TEIGE - von; if (ph < 0.12) for (let j = 0; j < n; j++) Z.ding('teigling', ...wurf(teigPlatz(teig + j), aufBlatt(n, j), ph / 0.12)); }
      if (i === 11) { const fertig = L.los ? k - 1 : k; brot = teil(BROTE, N, fertig); const neu = teil(BROTE, N, fertig + 1) - brot; if (L.los && ph > 0.90) for (let j = 0; j < neu; j++) Z.ding('laib', ...wurf(aufBlatt(neu, j), brotPlatz(brot + j), (ph - 0.90) / 0.10)); }
      Z.platz(P.bock); Z.last(brot >= BROTE ? 'laibe' : brot ? 'brot' + brot : teig >= TEIGE ? 'teig' : teig ? 'teig' + teig : 'brett', 0.42);
    }
    // Regal: A hat das warme Brot vom letzten Mal, B ist frei, bis er es dorthin rückt
    if (!da || nochDa(L, 8) || abgelegt(L, 13)) Z.platz(P.regalA).last('laibe', 0.42); if (liegt(L, 9, 15)) Z.platz(P.regalB).last('laibe', 0.42);
    // Schieber und Glutkrücke lehnen rechts am Ofen, wenn er sie nicht hat
    Z.platz([1.56, -0.16, 0]); const weg = u ? [u.id, 'schieben', true, 1] : null, W = Z.r; if ((i === 7 || i === 11) && L.los) W.fuehrt = 'schieber'; else if (i === 3 && L.los || u?.anim === 'schieben' && nebenbei(u)) W.fuehrt = 'haken'; /* bis der Körper die Bewegung zu Ende gebracht hat, bleibt es in seinen Händen */ Z.ding('schieber', 0, 0, 0, 0.12, 1, 1, W.fuehrt === 'schieber' ? weg : null); Z.ding('haken', 0.13, 0, 0.02, -0.1, 1, 1, W.fuehrt === 'haken' ? weg : null);
  },
};
// ---------- Waffenschmied ----------
// Schritte: 0 Kraxe abstellen · 1 Stab greifen · 2 in die Glut · 3 Blasebalg · 4 herausziehen · 5 Amboss · 6 Trog · 7 Schleifstein · 8 Griff · 9 Prüfen
// Maschinen drehen am Menschen: W.x läuft weiter, solange er da ist, und bleibt stehen, wo es war
const dreh = (r, T, _, an, k, je) => { const W = r.work?.T === undefined ? { T } : r.work, d = T - W.T; W.T = T; if (an && d > 0 && d < 4) W[k] = (W[k] || 0) + d * je; return W; };
// Glühendes Eisen unter dem Hammer (Schritt 5). Es liegt da, bis der Körper wirklich aufhört zu schlagen, im selben Bild hat er es in der Zange (handgriff.js, fest 2)
// Die Zange greift rechts vom Schlagpunkt. Das Eisen bleibt auf der Bahn liegen,
// auch beim letzten Schlag. Erst beim Aufnehmen hebt die Zange es als Ganzes an.
function eisen(Z, platz, y, L, sein, spule = false) {
  const W = Z.r, an = L.i === 5 && L.los, g = L.h / L.N;
  if (an) W.eisen = spule && g >= 0.5 ? (g < 0.8 ? 'drahtglut' : 'drahtrot') : 'glut' + min(2, floor(3 * g));
  if (!an && !(sein && (L.i === 5 || L.i === 6) && W.eisen)) return;
  const art = W.eisen, hand = [L.u.id, 'hammer', an];
  Z.platz(platz);
  if (art[0] === 'd') Z.last(art, 0.35, 1, hand);
  else Z.ding(art, 0, y, 0.37, 0, 1, 1, hand);
}
const smith = {
  antrieb(w, b, T, r) {
    const G = gewerkVon(w, b), L = lage(w, b, G, 0, T), u = L.u || w.unit(b.ws?.[0]), W = dreh(r, T, L, u?.anim === 'schleifen' && u.inb === b.id && amPlatz(u), 'stein', 0.55); W.kurbel = L.i === 3 && L.los ? kurbelwinkel(L.lauf / (clip('kurbeln').dur * 10)) : 0; return W;
  },
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), { i, h } = L;
    if (L.u && abgelegt(L, 0)) Z.platz(P.eisen).last(nochDa(L, 1) ? 'iron' : 'kraxe');
    if (liegt(L, 2, 4)) { const f = i === 3 ? L.t / max(1, L.n) : i > 3 ? 1 : 0; Z.platz(P.esse).last(f < 0.35 ? 'stab' : f < 0.7 ? 'stabrot' : 'glut', 0.62); }
    if (i === 3 && L.los) { if (Z.neu('balg', h) && h) Z.platz(P.esse).funke(0, 0.66, 0.62, 0.7); } else Z.neu('balg', 0);
    eisen(Z, P.amboss, 0.38, L, L.u?.carry === 'glut');
    // Nur solange das glühende Eisen eintaucht. Eine große Dauerwolke verdeckt
    // sonst den ganzen Trog samt Händen bis weit nach dem Herausziehen.
    if (i === 6 && L.los && L.lauf > 9 && L.lauf < 13) Z.platz(P.trog).dampf(0, 0, 0.32, 0.42, 0.29 - 0.035 * (L.lauf - 9));
  },
};
// ---------- Mühle ----------
// Müller: 0 Garben hinlegen · 1 Dreschen · 2 Raffen · 3 Sack heben · 4 im Turm. Knecht: 0 Garben an den Haken · 1 hochziehen, Mehl herunter · 2 Mehl nehmen
const FLACH = 0.125; // so tief sinkt ein leerer Sack zusammen
const mill = {
  zeichne(Z, b, G, w, T) {
    const P = G.platz, A = lage(w, b, G, 0, T), B = lage(w, b, G, 1, T); let hak = 0.30, schwenk = 0; if (A.u) {
      const { i } = A, f = A.t / max(1, A.n); Z.platz(P.leg);
      if (abgelegt(A, 0) && i < 3) { const s = i === 1 ? 0.07 * A.h / A.N : i === 2 ? 0.07 + 0.14 * weich(f / 0.7) : 0; if (s < 0.2) { Z.y -= s; Z.last('wheat'); Z.y += s; } } // Die Garben werden unter dem Flegel flach
      if (i === 2 && f > 0.25 || i === 3 && !hat(A)) { Z.y -= i === 2 ? FLACH * (1 - weich((f - 0.25) / 0.7)) : 0; Z.last('korn'); }
      if (i === 4 && A.los && A.u.inside === b.id) Z.platz([0, 1.42, 0]).dampf(0, 0, 0.55, 0, 0.8, 'dustwork'); // Mehlstaub aus der Tür
    }
    // Winde: Die Garben steigen, schwenken über die Galerie in den Turm, das Mehl kommt denselben Weg zurück
    Z.platz(P.haken); if (B.u && abgelegt(B, 0) && nochDa(B, 2)) {
      const f = B.i === 1 ? B.t / max(1, B.n) : B.i > 1 ? 1 : 0, auf = f < 0.5 ? weich(f / 0.40) : weich((1 - f) / 0.40), ein = f < 0.5 ? weich((f - 0.36) / 0.13) : weich((0.64 - f) / 0.13), { x, y, z } = Z, h = 1.78 * auf; hak = h + 0.17;
      schwenk = 0.95 * ein;
      if (ein < 1) { const d = schwenk, a = Z.a - 0.77; Z.y = y + h; Z.x = x + sin(a) * d; Z.z = z + Math.cos(a) * d; Z.last(f < 0.5 ? 'wheat' : 'flour'); Z.x = x; Z.y = y; Z.z = z; } else hak = 1.95;
    }
    // Die Last schwenkt in die Galerie. Das untere Seilende folgt ihr.
    Z.seil('strick', [0, MUEHLE.oben - 0.05, 0.235], [sin(-0.77) * schwenk, hak, 0.235 + Math.cos(0.77) * schwenk]);
  },
};
// ---------- Brauhaus ----------
// 0 Kiepe abstellen · 1 Korb füllen · 2 heben · 3 in den Kessel · 4 Korb zurück · 5 Rühren · 6 Ablassen · 7 leeres Fass · 8 auf den Bock · 9 Zapfen · 10 Fass nehmen
const brewery = {
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), { i } = L, f = L.t / max(1, L.n), da = !!L.u;
    // Die leere Kiepe bleibt stehen, die nächste kommt an ihre Stelle. Der Korb daneben wird voll
    Z.platz(P.kiepe).last(da && abgelegt(L, 0) && (i < 1 || i === 1 && L.h < 1) ? 'hops' : 'kiepe');
    if (!da || i < 2 || (i === 2 && !hat(L)) || abgelegt(L, 4)) Z.platz(P.korb).last(da && (i === 2 || i === 1 && L.h && (L.h > 1 || L.seit > 6)) ? 'dolden' : 'korb');
    if (da && L.los && (i === 3 && f > 0.4 || i === 5)) Z.platz(P.tritt).dampf(0, 0, 0.62, 0.74, i === 3 ? 0.36 : 0.43);
    // Der Sud läuft in den Bottich, bis er mit dem Fass kommt, und vom Bottich ins Fass
    if (da && (i === 6 && L.los && L.h || i === 7)) Z.platz([BRAUHAUS.hahn[0] + 0.045, 1.14, 0]).teil('strahl', 0, 0.55, 0, 0, 0, 0, 1, 0.13, 1);
    if (da && i === 9 && L.los && L.h) { Z.platz([BRAUHAUS.bock[0] + 0.125, BRAUHAUS.bock[1], 0]).teil('strahl', 0, 0.63, 0.03, 0, 0, 0, 0.8, 0.09, 0.8); }
    fassreihe(Z, w, b, L, P.stapel, BRAUHAUS, 7);
    if (liegt(L, 8, 10)) Z.platz(P.fass).last('fass', 0.42);
  },
};
// ---------- Kelter ----------
// 0 Kiepe auskippen · 1 abstellen · 2 Treten · 3 Eimer · 4 Schöpfen · 5 in den Presskorb · 6 Eimer zurück · 7 leeres Fass · 8 unter die Rinne · 9 Pressbaum · 10 volles Fass nehmen
// Der Pressbaum dreht mit jedem Zug eine Achteldrehung. In der ersten Hälfte zieht er zu, in der zweiten lässt er ihn wieder auf, damit der Korb frei wird
const zug = L => { const D = clip('seilziehen').dur * 5, n = max(2, Math.round(L.n / D)), t = L.t / D, k = floor(t), f = k + weich((t - k) / 0.55), m = n / 2; return f < m ? f : max(0, n - f); };
const winepress = {
  antrieb(w, b, T, r) {
    const W = r.work?.tief === undefined ? {} : r.work, L = lage(w, b, gewerkVon(w, b), 0, T), z = L.i === 9 && L.u ? zug(L) : 0;
    // Der Korbrand liegt bei 0,70. Erst mit den beiden Seilzügen
    // schließt die Platte den Einfüllspalt und drückt in den Korb.
    W.spindel = z * PI / 4;
    W.tief = 0.24 * (klemm(z / 2) * 2 - 1);
    return W;
  },
  zeichne(Z, b, G, w, T) {
    const P = G.platz, K = KELTER, L = lage(w, b, G, 0, T), { i } = L, f = L.t / max(1, L.n), da = !!L.u, [bx, bz] = K.bottich;
    // Trauben im Bottich: hoch, wenn die Kiepe leer ist, unter den Füßen werden sie zu Maische, dann schöpft er sie heraus
    Z.platz([bx, bz, 0]); const seit = da ? T - L.u.at : 0, kippt = !da || i > 0 ? 0 : L.u.carry === 'grape' ? (L.los ? seit : 0) : L.u.carry !== 'kiepe' && !abgestellt(L.u) ? 0 : L.u.anim === 'setz' && seit > 4.5 ? seit : 99; // Takte seit dem Kippen, auch über den einen Takt hinweg, in dem die Last wechselt und kein Schritt läuft. Danach bleibt er voll
    const voll = !da ? 0 : i === 0 ? weich((kippt - 4) / 4) : i < 2 ? 1 : i === 2 ? 1 - 0.6 * f : i < 4 ? 0.4 : i === 4 ? 0.4 * (1 - weich((f - 0.35) / 0.2)) : 0, saft = da && i === 2 ? weich(f) : da && i > 2 && i < 5 ? 1 : 0;
    const eb = i === 4 ? 1 - weich((f - 0.35) / 0.2) : 1, br = i === 0 ? Math.sqrt(voll) : i === 4 ? Math.sqrt(eb) : 1, zu = i === 0 ? 1 - br : 0; // Der Haufen wächst vom Rand her, an dem er kippt. Beim Ausschöpfen läuft der Rest in der Mitte zusammen, der Boden wird frei
    if (voll > 0.02) Z.teil('trauben', 0.44 * zu, 0.215 + 0.075 * voll, 0.20 * zu, 0, 0, 0, br, 1, br); if (saft > 0.02 && eb > 0.02) Z.teil('most', 0, 0.21 + 0.075 * saft * eb, 0, 0, 0, 0, br, 1, br);
    if (i === 0 && kippt > 4 && kippt < 9 && L.u.anim === 'setz') { Z.platz(P.kipp); for (let k = 0; k < 9; k++) { const g = klemm((kippt - 4 - 0.25 * k) / 2.4); if (g > 0 && g < 1) Z.teil('traube', (k % 3 - 1) * 0.06, 0.48 - 0.22 * g * g, -0.20 - 0.26 * g, k); } }
    Z.platz(P.kiepe).last('kiepe'); /* die leere vom letzten Mal bleibt stehen, die nächste kommt genau darauf */ if (!da || nochDa(L, 3) || abgelegt(L, 6)) Z.platz(P.rand).last('eimer');
    // Der volle Korb reicht knapp unter den Rand. Beim Pressen folgt
    // das Gut der Platte bis zum Tiefpunkt und läuft beim Lösen aus.
    const platte = 0.70 - (Z.r.work?.tief ?? -0.24);
    if (da && i >= 5 && i <= 9) {
      const masse = i === 5 ? 0.31 * weich((f - 0.30) / 0.27)
        : i !== 9 ? 0.31 : f < 0.5 ? min(0.31, platte - 0.35) : 0.11 * (1 - weich((f - 0.5) / 0.45));
      if (masse > 0.001) Z.platz([...K.presse, 0]).teil('pressgut', 0, 0.35 + masse, 0, 0, 0, 0, 1, masse, 1);
    }
    // Seil vom Pressbaum zur Rolle, Most aus der Presse
    const a = Z.r.work?.spindel || 0, y = 1.07 - (Z.r.work?.tief ?? -0.24); Z.platz([0, 0, 0]); Z.seil('strick', [K.presse[0] - 0.55 * Math.cos(a), y, K.presse[1] + 0.55 * sin(a)], [K.seil[0], K.rolle, K.seil[1]]);
    if (da && i === 9 && (platte <= 0.66 || f >= 0.5) && f < 0.95) { const [x, z, h] = K.auslauf; Z.platz([x, z, 0]).seil('weinstrahl', [0, h, 0], [0, 0.16, K.most * 0.7]); } // im Bogen ins Spundloch, bis er es holt
    fassreihe(Z, w, b, L, P.fass, K, 7, 'weinfass'); if (liegt(L, 8, 10)) Z.platz(P.most).last('weinfass');
  },
};
// ---------- Wirtshaus ----------
// Fässer vor dem Haus, eines je drei Bier, die Kanne auf der Anrichte, der Strahl am Hahn
const inn = {
  zeichne(Z, b, G, w, T) {
    const P = G.platz, u = w.unit(b.ws?.[0]), n = min(G.fass.length, Math.ceil((b.ale || 0) / 3 - 0.01)); for (let k = 0; k < n; k++) Z.platz(G.fass[k]).last('ale');
    const g = u?.carry, weg = g === 'kanne' || g === 'bierkanne' || !!(u && abgestellt(u)); if (!weg) Z.platz(P.anrichte).last(b.st?.kanne ? 'bierkanne' : 'kanne', 0.42);
    if (u?.anim === 'tauchen' && amPlatz(u) && T - u.at > 6 && T - u.at < 16) Z.platz([0.36, 0.12, 0]).teil('strahl', 0, 0.33, 0, 0, 0, 0, 0.7, 0.06, 0.7);
  },
};
// ---------- Gerberei ----------
// 0 Kalk · 1 auf den Schabebaum · 2 Schaben · 3 nehmen · 4 Lohe · 5 auf den Werktisch · 6 Nieten · 7 Harnisch nehmen
const tanner = {
  antrieb(w, b, T, r) { const u = w.unit(b.ws?.[0]), L = lage(w, b, gewerkVon(w, b), 0, T); return dreh(r, T, L, u?.inb === b.id && amPlatz(u) && (u.anim === 'stir' || (L.i === 4 && L.los)), 'haspel', 0.09); },
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), { i } = L;
    if (liegt(L, 1, 3)) Z.platz(P.baum).last(i > 2 || i === 2 && L.h / L.N > 0.5 ? 'bloesse' : 'kalkhaut', 0.62);
    if (liegt(L, 5, 7)) Z.platz(P.bock).last(i > 6 || i === 6 && L.h >= L.N ? 'leather' : 'leder', 0.42);
  },
};
// ---------- Weberei ----------
// 0 Wollsack · 1 Spinnen · 2 3 Garn zum Webstuhl · 4 Weben · 5 Tuch nehmen · 6 Färben · 7 nasses aufhängen · 8 trockenes nehmen · 9 Nähen
const weaver = {
  antrieb(w, b, T, r) { const u = w.unit(b.ws?.[0]), P = gewerkVon(w, b).platz.rad, [x, z] = w.toWorld(b, P[0], P[1]); return dreh(r, T, null, u?.anim === 'sew' && amPlatz(u) && Math.hypot(u.x - x, u.z - z) < 0.1, 'rad', 0.6); },
  zeichne(Z, b, G, w, T) {
    const P = G.platz, u = w.unit(b.ws?.[0]), [q, nr] = wechselrolle(w, u), L = lage(w, b, G, nr, T), da = !!L.u, { i } = L, f = L.t / max(1, L.n), X = nr ? 'B' : 'A', Y = nr ? 'A' : 'B';
    if (liegt(L, 0, 1) && (i === 0 || f < 1)) {
      Z.platz(P.wolle); Z.last('wool', 0.1, i === 1 ? 1 - 0.85 * weich(f) : 1);
    }
    // Von der fertigen Bahn auf der unteren Walze nimmt sie einen Ballen ab.
    if (da && (i === 4 && f > 0.65 || i === 5 && !hat(L))) Z.platz(P.stuhl).last('tuch', 0.42, i === 4 ? weich((f - 0.65) / 0.35) : 1);
    const garn = (n, p) => { if (n > 0) Z.platz(P[p]).last(n > 5 ? 'garn' : 'garn' + n, 0.33); }; if (da) { garn(i === 1 ? floor(6 * f + 0.3) : i === 2 && !hat(L) ? 6 : 0, 'garn'); garn(liegt(L, 3, 5) ? (i === 4 ? Math.ceil(6 * (1 - f)) : i < 4 ? 6 : 0) : 0, 'korb'); } else if (nebenarbeit(w, b, 'griff')) garn(1, 'korb');
    if (!u || nochDa(L, 8) && q) Z.platz(P['gestell' + Y]).last('rottuch', 0.62); if (u && (abgelegt(L, 7) || !q)) Z.platz(P['gestell' + X]).last(q || u.carry ? 'nasstuch' : 'rottuch', 0.62); // trocken ist es erst, wenn sie das Gewand abgegeben hat: Das sieht sie so wenig wie wir
  },
};
// ---------- Harnischmacher ----------
// 0 Kraxe · 1 Stab · 2 in den Ofen · 3 Schüren · 4 heraus · 5 Draht · 6 Spule ablegen · 7 Ringe hauen · 8 ordnen · 9 Nieten · 10 wenden · 11 letzte Ringe · 12 aufnehmen · 13 Prüfen
const armourer = {
  antrieb(w, b, T, r) { const u = w.unit(b.ws?.[0]); return dreh(r, T, null, u?.anim === 'schleifen' && u.inb === b.id && amPlatz(u), 'stein', 0.5); },
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), { i } = L, f = L.t / max(1, L.n);
    if (L.u && abgelegt(L, 0)) Z.platz(P.eisen).last(nochDa(L, 1) ? 'iron' : 'kraxe');
    if (liegt(L, 2, 4)) { const h = i === 3 ? f : i > 3 ? 1 : 0; Z.platz(P.ofen).last(h < 0.35 ? 'stab' : h < 0.7 ? 'stabrot' : 'glut', 0.35); }
    eisen(Z, P.bank, 0.346, L, true, true);
    if (nebenarbeit(w, b, 'griff')) Z.platz(P.bank).last('draht', 0.35);
    if (liegt(L, 6, 12)) Z.platz(P.bank).last(i < 9 ? 'draht' : i === 9 ? (L.h / L.N < 0.35 ? 'geflecht1' : 'geflecht2') : i === 10 ? 'geflecht2' : i === 11 && L.h / L.N < 0.4 ? 'geflecht2' : 'geflecht', 0.35);
  },
};
// ---------- Bogner ----------
// 0 Holz · 1 Stab · 2 einspannen · 3 Schaben · 4 heraus · 5 Sehne · 6 Zielen · 7 Schuss (Armbrust: 4 Nuss und Bügel, dann alles einen Schritt später)
const bowyer = {
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), arm = !!G.rollen[0].kette[8], { i } = L, e = arm ? 5 : 4, f = L.t / max(1, L.n);
    if (liegt(L, 0, 1)) Z.platz(P.holz).last('wood');
    if (liegt(L, 2, e)) Z.platz(P.bank).last(i < 3 || i === 3 && f < 0.55 ? 'rohling' : arm ? 'armroh' : 'bogenroh', 0.42);
    // Nicht schon vor dem ersten Schuss einen Pfeil zeigen. Bogen und Armbrust
    // lösen zu unterschiedlichen Zeitpunkten, derselbe Takt gilt für die Sehne.
    const schuss = arm ? 'xshoot' : 'shoot', c = clip(schuss);
    const flug = L.los && L.s.a === schuss ? (L.lauf - c.hit * c.dur * 10) / 2.2 : 0;
    const [, tz, ty] = BOGNER.ziel, D = P.bahn[1] - tz, y = arm ? 0.775 : 0.82;
    Z.platz(P.bahn);
    if (flug > 0 && flug < 1) Z.ding('pfeil', (arm ? -0.09 : -0.04) * (1 - flug), y + (ty - y) * flug + 0.12 * flug * (1 - flug), 0.36 + (D - 0.54) * flug);
    else if (flug >= 1 || !L.u && w.unit(b.ws?.[0])?.carry === (arm ? 'xbow' : 'bow')) Z.ding('pfeil', 0, ty, D - 0.18);
  },
};
// ---------- Schäfter ----------
// 0 Holz · 1 Stange · (Langspieß: 2 Schnitzbank · 3 Schälen · 4 nehmen) · einspannen · Drechseln · heraus · auf den Bock · Spitze · nehmen
const shafter = {
  antrieb(w, b, T, r) {
    const G = gewerkVon(w, b), L = lage(w, b, G, 0, T), v = G.rollen[0].kette.length - 6;
    const W = r.work || {};
    W.an = liegt(L, v, v + 2);
    // Der Fuß gibt den Hub vor. Die Schnur wickelt sich um die eingesetzte
    // Stange und läuft beim zweiten Halbschritt auf derselben Bahn zurück.
    W.hub = L.i === v + 1 && L.los ? (1 - Math.cos(2 * PI * phase(L))) / 2 : 0;
    W.welle = 4 * W.hub;
    return W;
  },
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), v = G.rollen[0].kette.length - 6, { i } = L;
    if (liegt(L, 0, 1)) Z.platz(P.holz).last('wood');
    if (v > 2 && liegt(L, 2, 4) || nebenarbeit(w, b, 'schaben')) Z.platz(P.schnitz).last('stange', 0.42);
    if (liegt(L, v + 3, v + 5)) Z.platz(P.bock).last(i === v + 5 || i === v + 4 && L.h / L.N > 0.4 ? (v > 2 ? 'pike' : 'spear') : 'stange', 0.42);
    if (i === v + 1 && L.los) { if (Z.neu('span', L.h) && L.h) { const [X, Y, ZZ] = (Z.platz(P.dreh), Z.welt(0, 0.45, 0.30)); Z.E.push({ stoss: 'chips', x: X, y: Y, z: ZZ, s: 0.35, dir: [0, 0, 0] }); } } else Z.neu('span', 0);
  },
};
// ---------- Kerzenzieher ----------
// 0 Wachs in den Kessel · 1 Kiste ab · 2 Rühren · 3 Reif mit Dochten · 4 Tauchen · 5 aufhängen · 6 trockene nehmen · 7 Einpacken
const wechselrolle = (w, u) => { const q = u && amWerk(u); return [q, q ? floor(q.k / 100) % 2 : u ? (u.wi + (u.dg || 0) + 1) % 2 : 0]; }; // Vor dem ersten Durchgang hängt das trockene Stück schon auf B.
const chandler = {
  antrieb: () => ({ rad: 0 }),
  zeichne(Z, b, G, w, T) {
    const P = G.platz, u = w.unit(b.ws?.[0]), [q, nr] = wechselrolle(w, u), L = lage(w, b, G, nr, T), { i } = L, X = nr ? 'B' : 'A', Y = nr ? 'A' : 'B';
    if (L.u && abgelegt(L, 1)) Z.platz(P.kiste).last('wachskiste');
    // Dochte und fertige Kerzen teilen sich den Tisch. Der nächste Reif kommt erst nach der Abgabe.
    if (q ? nochDa(L, 3) : u?.carry !== 'candle') Z.platz(P.dochte).last('dochte', 0.62);
    if (u?.carry) {
      // Der Reif hängt über dem Packtisch. Die fertige Kiste steht unten.
      // Neben dem Kessel sitzt die Wachskiste waagerecht auf einem Brett.
      for (const p of ['kessel', 'packen']) {
        const [x, z] = w.toWorld(b, P[p][0], P[p][1]);
        if (Math.hypot(u.x - x, u.z - z) < 0.1) Z.r.dabei = [p, T, u.id];
      }
      // Der Körper beendet den Griff bisweilen noch, wenn die Figur schon losgeht.
      const H = Z.r.dabei;
      if (H && u.id === H[2] && T >= H[1] && T - H[1] < 6) {
        Z.platz(P[H[0]]);
        if (H[0] === 'kessel') { Z.x += 0.15 * Z.c; Z.z -= 0.15 * Z.s; Z.y += 0.23; }
        Z.last(u.carry, u.carry === 'kerzenreif' ? 0.62 : 0.42, 1, [u.id, 'griff', T === H[1] && u.anim === 'griff']);
      }
    }
    if (!u || nochDa(L, 6) && q) Z.platz(P['gestell' + Y]).last('kerzenreif', 0.62); if (u && (abgelegt(L, 5) || !q)) Z.platz(P['gestell' + X]).last('kerzenreif', 0.62);
  },
};
// Reihe leerer Fässer: Hat er das vorderste, rollen die anderen nach. Wie viele fehlen, sagen seine Durchgänge (u.dg), auch zwischen zwei Ketten. Ist die Reihe leer, bleibt sie es, bis er das letzte volle Fass im Lager abgegeben hat: Von dort kommen leere zurück, während er fort ist. schritt: hier nimmt er es
export const fehlt = (L, u, zahl, schritt) => { if (L.u) return ((L.u.dg || 1) - 1) % zahl + (L.i > schritt || L.i === schritt && hat(L) ? 1 : 0); const n = (u?.dg || 0) % zahl; return n || (u?.dg && u.carry ? zahl : 0); };
export function fassreihe(Z, w, b, L, platz, { je, zahl }, schritt, art = 'fass') {
  const T = Z.T, n = zahl - fehlt(L, w.unit(b.ws?.[0]), zahl, schritt), R = (Z.r.fass ||= { n, t: -99 }); if (R.n !== n) { R.t = n === R.n - 1 ? T : -99; R.n = n; } if (T < R.t) R.t = -99;
  const roll = 1 - weich((T - R.t - 6) / 9); Z.platz(platz); const { x, z } = Z; for (let k = 0; k < n; k++) { const d = (k + roll) * je; Z.x = x + Z.s * d; Z.z = z + Z.c * d; Z.last(art); }
}
// Formen im Stoff der Gebäude (kit.js), Maß 1, werden gestreckt
const flach = (m, r, o) => { for (let i = 0; i < 12; i++) { const a = 2 * PI * i / 12, b = 2 * PI * (i + 1) / 12; m.tri3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(sin(b) * r, 0, Math.cos(b) * r), new THREE.Vector3(sin(a) * r, 0, Math.cos(a) * r), o); } }, BEERE = ['#6d3f63', '#58304f', '#7c4a70'].map(lin);
export const HANDWERKSFORM = {
  trauben: m => { flach(m, 0.485, { c: BEERE[1], lay: LAY.LEAF, noAO: true }); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.44 * Math.sqrt((i + 0.5) / 16); m.blob(sin(a) * r, -0.01, Math.cos(a) * r, 0.055, { c: BEERE[i % 3], lay: LAY.PLAIN, nu: 6, nv: 3, half: true, sq: 0.6 }); } },
  pressgut: m => m.cyl(0, -1, 0, 0.345, 0.345, 1, 12, { c: BEERE[1], lay: LAY.LEAF, noAO: true }),
  most: m => flach(m, 0.488, { c: lin('#4a1f3a'), lay: LAY.PLAIN, noAO: true }), traube: m => m.blob(0, 0, 0, 0.035, { c: BEERE[2], lay: LAY.PLAIN, nu: 6, nv: 4 }), weinstrahl: m => m.cyl(0, -1, 0, 0.012, 0.010, 1, 6, { c: lin('#5a1f3c'), lay: LAY.PLAIN, bottom: true }),
  strahl: m => m.cyl(0, -1, 0, 0.016, 0.012, 1, 6, { c: lin('#e0a238'), lay: LAY.PLAIN, bottom: true }),
  strick: m => m.cyl(0, -1, 0, 0.009, 0.009, 1, 5, { c: lin('#b79f6b'), lay: LAY.PLAIN, bottom: true }),
};
export const HANDWERKSBILD = { bakery, smith, mill, brewery, winepress, inn, tanner, weaver, armourer, bowyer, shafter, chandler };
