// Was die Figur beim laufenden Schritt des Regiebuchs (js/data/gewerke.js) zeigt, das man ihr nicht am Beruf ansieht: das Werkzeug dieses Schritts (wz), die Trageart beim Heben und Absetzen und wie tief sie dabei hinunter muss.
// Dazu der Gruß (o.gruss, js/sim/runde.js) und der Hocker, den niemand braucht, der auf einer Bank sitzt.
// Setzt für FigureView.add: o.wz (Namen aus PROPS oder null), o.trage (Name der Last, die gleich in der Hand ist oder eben noch war), o.tief (Zielhöhe über Grund, 0,1 = Boden), o.bleibt (die Last bleibt bei ihm, nur ihr Inhalt wechselt: abkippen oder beladen), o.fest (sie steht vorher oder nachher genau dort in der Welt; bei der Arbeit: Schritt mit liegt, die mitgebrachte Last liegt ab jetzt vor ihm; 2: Last und Werkstück sind dasselbe Stück, es wechselt ohne Blenden von der einen Hand in die andere), o.lang (Takte des Griffs, wenn er länger dauert als GRIFF), o.dazu (was gerade vorn auf dem Werkzeug liegt)
import { schrittVon, amUfer, uferFrei, fangstand, wildGegriffen, handelspartner, greifOrt, gleichInDerHand, griffTakte, restTakte, ablage, gewerkVon, inDenArmen, traegerGriff, imZug } from '../sim/gewerk.js';
import { haelt } from './lagergriff.js';
import { stellplatz, gekippt, amBoden } from './lagerplatz.js';
import { last } from './fuhrmann.js';
import { lage, imGriff } from './werkstueck.js';
import { auftritt } from './figures/jonglieren.js';
import { jagdgriff } from './figures/jagd.js';
import { FANG } from './figures/arbeit-fisch.js';
import { RUTE_AB, wurfweite } from './figures/schwimmer.js';
import { hoflast } from './werkstueck-hof.js';
import { GRIFF } from '../data/gewerke.js';
import { gruss } from '../sim/runde.js';
import { aufBank } from './bank.js';
import { CLIPS } from './figures/clips.js';

const { max, floor } = Math, GREIFT = new Set(['heb', 'setz']);
// Der Handkorb hängt auch beim Pflücken und Schneiden am Arm, neben dem Werkzeug des Schritts
const AMARM = new Set(['handkorb', 'handapfel', 'handtraube', 'handdolde']), GEHT = new Set(['idle', 'walk', 'run', 'carry']), KEIN = [], BEIDE = new Map();
const mitKorb = (L, g) => { let M = BEIDE.get(L); if (!M) BEIDE.set(L, M = {}); return (M[g] ||= [...L, g]); };
// Wer ohne Karren trägt, hat ein paar Steine oder Erz auf der Kraxe, nicht die volle Last: Die Kraxe ist die Last der Figur, was darauf liegt, zeichnet last() nach dem Körper (o.auf, js/stage.js). Beim Beladen hat er sie auf den Armen
function traeger(w, u, m, o, T) {
  const g = u.carry, b = w.bld(u.job); if (!(g === 'stone' || g === 'iron') && !m.kipp || !b || !gewerkVon(w, b)?.lade || u.cn >= 4 && g) return; const arm = inDenArmen(u);
  if (g === 'stone' || g === 'iron') { o.carry = arm ? 'steine' : 'kraxe'; o.auf = [arm ? 'arm' : 'kraxe', g, u.cn, m]; }
  // Rücklings am Lager: Was auf der Kraxe lag, gleitet auf den Stapel hinter ihm
  if (!m.kipp && traegerGriff(u) === 'kippen') { const s = Math.sin(u.yaw), c = Math.cos(u.yaw), L = w.stores(u.pl, 'stock').find(s => u.x > s.x - 0.6 && u.x < s.x + s.w + 0.6 && u.z > s.z - 0.6 && u.z < s.z + s.d + 0.6); m.kipp = gekippt({ w, g, x: u.x, z: u.z, n: Math.min(4, u.cn), S: stellplatz(handgriff.view, w, u.pl, g, L, u.x, u.z, -s, -c, 0.8, u.cn), gebucht: () => u.carry !== g }); }
  if (m.kipp && u.carry !== m.kipp.g) { const X = m.x - Math.sin(u.yaw) * 0.32, Z = m.z - Math.cos(u.yaw) * 0.32, K = m.kipp; K.t = T; K.von = K.S && m.oben || amBoden(X, w.hAt(X, Z) + 0.06, Z, u.yaw); m.kipp = null; } else if (m.kipp && w.t - m.kipp.seit > 30) m.kipp = null;
}
export function aufDenKoerper(stage, u, o) { const [wo, g, n, m] = o.auf; o.auf = null; m.oben = last(stage, u.id, wo, g, n); }
// Der Binder schiebt den Haufen mit der Gabel an den nächsten Platz (schiebt im Regiebuch). In der Rechnung geht er einfach. leib: sein Körper, wie man ihn sieht, davor zeichnet js/render/werkstueck-hof.js den Haufen
export function schiebt(w, u, m) {
  if (u.kind !== 'farmer') return; const L = handgriff.view && (handgriff.view.leib ||= new Map()); if (u.inb) L?.set(u.id, m); else L?.delete(u.id);
  if (u.inb && u.anim === 'walk' && imZug(w, u)) { m.will = 'push'; m.gabel = true; } else if (m.gabel) { m.will = undefined; m.gabel = false; }
}
const ANGEL = ['rod'];
export function handgriff(w, u, m, o, T) {
  griff(w, u, m, o, T); o.hofzeit = o.angel = null;
  o.handel = null;
  const gibt = u.u === 'gast' && u.kind === 'trader';
  if (gibt && (u.carry || m.an === 'setz') || u.pause === 'fest' && !u.job && m.an === 'heb') {
    const v = GREIFT.has(m.an) && handelspartner(w, u);
    if (gibt || v) o.handel = { id: o.id, gibt, u, v, t: T - m.anT, gut: o.trage || o.carry };
  }
  o.erlegt = u.hunt && u.u === 'wild' ? u : null; o.jagd = null;
  o.wurfzeit = o.wurfende = o.verbeugt = null;
  if (u.kind === 'jester' && (u.u === 'civ' || u.u === 'gast') && (m.an === 'juggle' || m.wurf)) auftritt(w, u, m, o, T, restTakte(u, 'juggle'));
  const ab = u.amUfer && amUfer(w, u);
  if (ab || u.kind === 'fisher' && m.an === 'fish') {
    const b = ab || w.bld(u.job);
    if (b?.fx != null && uferFrei(w, w.idx(b.fx, b.fz))) {
      const t = ab ? T - ab.uferkorb.seit : null;
      o.hofzeit = ab ? ab.uferkorb.stand : fangstand(u, u.anim === 'fish' ? T - w.t : 1);
      const k = o.scale || 0.92 + 0.13 * ((u.sd ?? 0.5) * 7.77 % 1);
      o.angel = { id: o.id, f: o.hofzeit * FANG.length, t, weit: wurfweite(w, b, k) };
      o.wz = t == null || t < RUTE_AB ? ANGEL : KEIN;
    } else o.wz = KEIN;
    o.fest = 1;
  }
  if (u.inb && u.inb === u.job) {
    if (u.kind === 'farmerF' && m.an === 'ernten' && o.wz?.[0] === 'messer') {
      const b = w.bld(u.job);
      if (b?.t === 'cabbage' && b.ph === 2) {
        const L = lage(w, b, gewerkVon(w, b), null, T, b.ph);
        if (L.los) o.hofzeit = L.t / 20;
      }
    }
    if (AMARM.has(u.carry) && (m.an === 'pluck' || m.an === 'griff')) {
      const b = w.bld(u.job), G = b && gewerkVon(w, b);
      if (G && b.ph === 2) {
        const k = schrittVon(w, u)?.k ?? 0, L = lage(w, b, G, floor(k / 100) % 10, T, b.ph);
        if (L.los && L.u === u && L.s.a === m.an && L.n) {
          o.hofzeit = L.t / L.n * (m.an === 'pluck' ? Math.max(1, Math.round(L.n / 16)) : 1);
          // Die erste Frucht liegt schon im Korb, bevor die Buchung
          // nach dem letzten Griff auf den vollen Handkorb wechselt.
          if (m.an === 'pluck' && u.carry === 'handkorb' && L.s.wird && o.hofzeit >= 0.82)
            o.wz = mitKorb(KEIN, L.s.wird[0]);
          o.dazu = b.t === 'orchard' ? 'pflueckapfel' : b.t === 'vineyard' ? 'lesetraube' : 'pflueckdolde';
        }
      }
    }
    // Der leere Korb steht anfangs auf derselben Ablage wie später der volle.
    if (u.kind === 'fisher' && m.an === 'heb' && o.trage === 'korb') o.tief = 0.405;
    if ((m.an === 'saw' && u.kind === 'fisher') || (m.an === 'pour' && (u.kind === 'dairymaid' || u.kind === 'swineherd'))) {
      const b = w.bld(u.job), G = b && gewerkVon(w, b);
      if (G && G.rollen) {
        const L = lage(w, b, G, u.kind === 'dairymaid' ? u.wi : null, T);
        o.hofzeit = L.s?.a === m.an && L.n ? L.t / L.n : 1;
      }
    }
  }
  // Beim Jäger nimmt bag das Tier von der Wiese. Die Buchung der Last
  // folgt einen Takt später. Dazwischen liegt es schon auf den Unterarmen.
  if (u.kind === 'hunter' && m.an === 'heb' && wildGegriffen(u)) o.carry = 'venison';
  if (u.kind === 'beekeeper' || u.kind === 'hunter') { o.carry = hoflast(u, o.carry, m.lager); o.trage = hoflast(u, o.trage, m.lager); }
  if (u.kind === 'hunter') jagdgriff(w, u, m, o, T, m.trage === 'venison');
}
const AUSGEGOSSEN = { pechkipp: ['pechleer'], fasskipp: ['fassleer'], maischkipp: ['leereimer'], hopfenkipp: ['hopfenleer'] };
const LAPPEN = ['lappen'], LEERER_EIMER = ['leereimer'], LEERE_SCHALE = ['schaleleer'];
function griff(w, u, m, o, T) {
  o.wz = o.trage = null; o.tief = 0.1; o.bleibt = o.fest = 0; o.lang = 0; o.rueck = 0; o.auf = o.dazu = null;
  if (u.u !== 'civ') {
    o.gruss = 0;
    if (u.u === 'gast' && u.kind === 'trader' && m.an === 'setz') {
      if (u.carry) m.trage = u.carry;
      o.trage = m.trage || null; o.fest = 1; o.tief = 0.59;
    }
    return;
  }
  if (m.grT !== w.t) { m.grT = w.t; m.gruss = gruss(w, u); } o.gruss = m.gruss; if (!u.job && u.pause !== 'feuer' && !GREIFT.has(m.an)) { o.wz = aufBank(w, u, m.an); return; }
  if (m.lager) {
    o.carry = haelt(m, T); o.fest = 1;
    if (m.an === m.lager.art) { o.trage = m.lager.last; o.tief = m.lager.h ?? 0.1; }
    return;
  }
  const griff = GREIFT.has(m.an), S = schrittVon(w, u), s = S?.da && S.s.a === m.an ? S.s : null; if (s) m.zeug = { an: m.an, at: m.anT, L: s.wz || null, r: s.rueck || 0, h: s.h || 0.1, n: griff ? s.t || 0 : 0, D: s.drauf ? (typeof s.drauf[0] === 'string' ? [s.drauf] : s.drauf) : null }; else if (griff && griffTakte(u, m.an)) m.zeug = { an: m.an, at: m.anT, L: null, r: 0, h: 0.1, n: griffTakte(u, m.an) }; else if (griff && !(m.zeug?.an === m.an && m.zeug.at === m.anT) && u.inb === u.job && w.bld(u.job)) m.zeug = { an: m.an, at: m.anT, L: null, r: 0, h: ablage(w, w.bld(u.job), u.x, u.z), n: 0 }; /* weggerufen: Er legt es ab, wo gerade Platz ist */ if (m.zeug?.an === m.an && m.zeug.at === m.anT) { o.wz = m.zeug.L; o.rueck = m.zeug.r; o.tief = m.zeug.h; o.lang = m.zeug.n; const D = m.zeug.D; if (D && (s || u.carry)) { const f = max(0, T - m.anT) / (CLIPS[m.an].dur * 10); for (const [n, von, bis, ganz] of D) { if (!s && !ganz) continue; /* nach dem letzten Takt des Schritts zeigt der Körper die Bewegung noch zu Ende: so lange bleibt die eingetauchte Last vorn, erst dann nimmt er sie als Last */ const g = ganz ? f : f % 1; if (g >= von && g < bis) o.dazu = n; } if (o.dazu && s?.stueck) { const b = w.bld(u.job), k = imGriff(lage(w, b, gewerkVon(w, b), floor(S.k / 100) % 10, T), s.stueck); o.dazu = k ? o.dazu + k : null; } } } // der Körper führt die Bewegung noch zu Ende, wenn die Rechnung schon weiter ist
  if (s) m.lehnt = s.lehnt ? m.anT : 0; else if (m.lehnt && m.lehnt !== m.anT && T - m.anT > 4) m.lehnt = 0; // sein Gerät lehnt gleich wieder an der Wand: Die Hand hat es sofort vergessen, sonst schwenkt es beim Umdrehen noch durchs Zimmer
  // Die Buchung wechselt auf halber Strecke. Im Bild erst den Strahl
  // auslaufen lassen, dann das leere Gefäß in denselben Händen halten.
  if (m.an === 'pour' && T - m.anT >= 0.72 * CLIPS.pour.dur * 10) {
    const leer = AUSGEGOSSEN[o.wz?.[0]];
    if (leer) o.wz = leer;
    if (u.carry === 'leereimer' && o.wz?.[0] === 'pail') o.wz = LEERER_EIMER;
    if (u.carry === 'schale' && (o.wz?.[0] === 'krautkipp' || o.wz?.[0] === 'trankkipp')) o.wz = LEERE_SCHALE;
  }
  // Am Kran hängt das Zugseil fest zwischen Rolle und Anleger.
  // Im Stall wischt der Knecht die Tränke, die Heuraufe richtet er von Hand.
  if (!s && m.an === 'seilziehen' && w.bld(u.job)?.t === 'speicherkran') o.wz = KEIN;
  if (!s && u.kind === 'groom') {
    const b = w.bld(u.job);
    if (m.an === 'griff' && b?.t === 'tourney') o.wz = LAPPEN;
    if (m.an === 'tauchen' && b) {
      // Nur der niedrige Heutrog im Gestüt steht quer zur Längsseite.
      const heu = b.t === 'gestuet' && Math.abs(Math.cos(u.yaw - b.rot * Math.PI / 2)) > 0.5;
      o.wz = heu ? KEIN : LAPPEN;
    }
  }
  if (AMARM.has(u.carry) && !griff && !GEHT.has(m.an)) o.wz = mitKorb(o.wz || KEIN, u.carry);
  if (!griff) { if (s) m.lag = s.liegt || 0; if (m.lag && (s || u.carry && m.an !== 'griff')) o.fest = 1; /* danach nimmt er sie genau dort wieder auf */ if (!o.fest && u.carry) o.fest = 2; if (m.lehnt && m.lehnt !== m.anT) o.fest ||= 1; m.trage = null; traeger(w, u, m, o, T); return; }
  o.fest = 1; if (m.kipptAt !== m.anT) { m.kipptAt = m.anT; m.kippt = u.carry && T - m.anT < GRIFF / 2 && (m.an === 'heb' || gleichInDerHand(u)) ? 1 : 0; } if (o.bleibt = m.kippt) o.carry = u.carry || gleichInDerHand(u);
  if (u.carry) m.trage = u.carry; else if (m.an === 'heb') m.trage = gleichInDerHand(u) || m.trage; // beim Heben steht die Last noch vor ihm, beim Absetzen schon
  // Am Markt kommt der Einkauf von der Bohle oder direkt vom Händler.
  // Auch im Buchungstakt bleibt die Hand auf derselben Höhe.
  if (!u.job && m.an === 'heb' && m.kaufAt !== m.anT) {
    m.kaufAt = m.anT;
    const art = greifOrt(u);
    m.kaufH = art === 'jahrmarkt' ? 0.59 : art === 'markt' || art === 'einkauf' ? 0.52 : 0.1;
  }
  if (!u.job && m.an === 'heb') o.tief = m.kaufH ?? 0.1;
  o.trage = m.trage || null; if (!s && u.pause === 'feuer') o.tief = 0.5; /* über den Beckenrand */ if (!s && u.job && gewerkVon(w, w.bld(u.job))?.lade) { if (inDenArmen(u) || traegerGriff(u) === 'aufheben') m.armAt = m.anT; o.trage = m.armAt === m.anT ? 'steine' : 'kraxe'; } traeger(w, u, m, o, T);
}
