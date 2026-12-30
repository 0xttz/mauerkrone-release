// Tageslauf der arbeitenden Leute: Feierabend, ein Bier, das Bett, der Morgen, dazu das Dach bei Gewitter und die Scheune bei Schnee.
// jobs.js ruft tagwerk(), bevor jemand den nächsten Schritt tut. Unterbrochen wird, indem Schritte vor die Arbeitsliste u.q gesetzt werden: Danach geht es genau dort weiter, wo die Hand aufgehört hat.
// Wer keine Arbeit hat, folgt seinem eigenen Tag in musse.js. Zeiten, Schichten und Türen stehen in js/data/tageslauf.js.
// Gespeichert werden u.heim (Wohnhaus), u.pause (warum gerade nicht bei der Arbeit) und u.pauseT (bis wann). Alles andere ergibt sich aus Uhr und Welt.
import { BLD } from '../data/buildings.js';
import { SEASON } from '../data/balance.js';
import { SPOTS } from '../data/spots/index.js';
import { UHR, SCHICHT, EIGEN, WACHE, MASS, DRIN, SCHEUNE, MAHL } from '../data/tageslauf.js';
import { hash2 } from '../core/rng.js';
import { hyp } from './unit.js';
import { setAnim, nodeOf } from './move.js';
import { go, spotWorld } from './jobs.js';
import { ausspannen, imGriff } from './fuhre.js';
import { houseCap } from './people.js';
import { mitmachen } from './musse.js';
import { bisTuer } from './viertel.js';
import { abstellen, beginnt, bisFrei, hofweg, mittendrin, imZug, raus, gewerkVon, schrittVon, weg, woBin } from './gewerk.js';
import { nimmtHaufen } from './ernte.js';
import { ZWISCHEN } from '../data/kinds.js';
import { DIENSTE } from '../data/gewerke-dienste.js';
import { GEWERKE, RAST, GRIFF } from '../data/gewerke.js';

// ---------- Uhr und Himmel ----------
const HELL = UHR.hell * SEASON, DUNKEL = SEASON - HELL, NACHT = 24 - UHR.unter + UHR.auf, STD = DUNKEL / NACHT, rund = t => ((t % SEASON) + SEASON) % SEASON; // STD: Takte einer Stunde bei Nacht
export const tagtakt = t => (t + UHR.versatz) % SEASON;   // Takt des Lichttags, 0 = Sonnenaufgang
export const beiStunde = h => (h >= UHR.auf && h < UHR.unter ? (h - UHR.auf) / (UHR.unter - UHR.auf) * HELL : HELL + ((h - UHR.unter + 24) % 24) * STD);
export const stunde = t => { const p = tagtakt(t); return p < HELL ? UHR.auf + (UHR.unter - UHR.auf) * p / HELL : (UHR.unter + (p - HELL) / STD) % 24; };
// Eine feste Stunde und der Kalender der Marienburg kennen keinen Tageslauf: Dort bliebe die Arbeit ewig liegen, oder der Tag wäre kürzer als mancher Weg
// Wer in den Einstellungen „immer Tag“ gewählt hat, bei dem geht auch niemand bei Sonnenschein schlafen (opt.immertag, gesetzt in js/game.js)
export const mitUhr = w => !w.opt.tagebuch && !w.opt.immertag && (w.opt.hour === undefined || w.opt.hour === null);
export const zwischen = (w, von, auf) => mitUhr(w) && liegt(tagtakt(w.t), beiStunde(von), beiStunde(auf)); // ist es gerade zwischen diesen Stunden?
const liegt = (p, von, auf) => (von <= auf ? p >= von && p < auf : p >= von || p < auf), noch = (w, p) => Math.round(rund(p - tagtakt(w.t))); // noch: Takte, bis der Tag so weit ist
// Was gerade für alle gilt, einmal je Takt bestimmt. ph: Takt des Lichttags, -1 ohne Tageslauf
export function himmel(w) {
  if (w._hi?.t === w.t) return w._hi; const x = w.flags.wx || {}, a = x.a || 0, z = w.time();
  return (w._hi = { t: w.t, ph: mitUhr(w) ? tagtakt(w.t) : -1, sturm: x.k === 'storm' && a > MASS.sturm, nass: (x.k === 'rain' || x.k === 'storm') && a > MASS.sturm, schnee: (x.k === 'snow' && a > MASS.schnee) || (z.season === 3 && z.f > MASS.decke[0] && z.f < MASS.decke[1]) });
}

// ---------- Schritte ----------
const tuer = (w, b, lauf) => { const [x, z] = w.door(b); return lauf ? ['go', x, z, lauf] : go(x, z); };
const mitte = b => { const s = BLD[b.t].s, d = SPOTS[b.t]?.door || [0, s[1] / 2 + 0.5]; return [[d[0] * 0.5, Math.max(0, s[1] / 2 - 1.5)]]; };
export const eingang = (w, b) => { const D = DRIN[w.pl[b.pl]?.bauweise + ':' + b.t] || DRIN[b.t]; return ((typeof D === 'function' ? D(b) : D) || mitte(b)).map(([x, z, h]) => (h ? [...w.toWorld(b, x, z), b.y + h] : w.toWorld(b, x, z))); }; // die Punkte in Weltmaß, dazu die Höhe, wenn man auf einer Stufe steht
// Hinein durch die Tür, dort etwas tun und wieder heraus: So besucht die Heilerin ihre Kranken
const ueberDie = b => ([x, z, y = null]) => ['in', x, z, null, y, b.id]; // Tritt über die Schwelle
export const besuch = (w, b, ...tun) => { const V = eingang(w, b), tritt = ueberDie(b); return [tuer(w, b), ...V.map(tritt), ...tun, tritt(V[0])]; };
// Durch die Tür ins Haus und dort bleiben bis zum Takt t. Wer schon drin ist (inb: Haus, in dem er dann steckt), tritt nur nach hinten; auf dem eigenen Hof fällt der Weg vors Tor weg
export function insHaus(w, b, t, lauf = 0, inb = 0, u = null) { // u: wer es ist, dann geht er in seiner Werkstatt ums Gerät herum
  const V = eingang(w, b), da = inb === b.id, S = da ? [] : [tuer(w, b, lauf)], tritt = ueberDie(b), H = !da || u ? hofweg(w, da ? u : null, b, 'drin') : null; if (H) return [...S, ...H, ['hide', b.id, t], ...H.slice(0, -1).reverse()];
  S.push(...(da && BLD[b.t].walk === 'block' ? V.slice(-1) : V).map(tritt), ['hide', b.id, t], tritt(V[0])); return S; // heraus geht es wieder durch dieselbe Tür
}
// Schritte S vor die laufende Arbeit setzen. Wer irgendwo zugange war, kehrt danach dorthin zurück; wer unterwegs war, geht weiter; wer hinter jemandem herlief, fängt danach neu an
export function unterbrich(w, u, S) {
  const o = u.q[0], k = o?.[0], q = u.q[1]; if (k === 'in' && !u.inb && o[5] && w.occ[w.idx(u.x, u.z)] === o[5]) u.inb = o[5]; // schon durch die Tür, aber noch nicht an seinem Platz: Er geht durch die Tür wieder hinaus
  const mitten = (k === 'load' || k === 'drop' || k === 'stell') && q?.[0] === 'do' && (q[1] === 'heb' || q[1] === 'setz') ? [['do', q[1], 3, u.yaw]] : []; // zwischen Bücken und Aufrichten: Danach bückt er sich noch einmal
  const h = u.inb ? w.bld(u.inb) : null, zug = h && imZug(w, u) ? nimmtHaufen(w, u, gewerkVon(w, h)) : [], fort = S.some(s => s[0] === 'go' || s[0] === 'loesch'), ruhig = h && fort && !u.inside && (k === 'do' || k === 'neben') && !S.some(s => s[0] === 'loesch' || s[0] === 'go' && s[3]), R0 = ruhig && hofweg(w, u, h, 'tor') || [], R = R0.length ? R0 : h && fort ? raus(w, u, h) : [], E = R0.length ? R.slice(0, -1).reverse() : R.slice().reverse(); let Z = []; // R: aus der Werkstatt geht er ums Gerät herum, aus dem Acker durch das Geschnittene, E: so auch zurück, außer es eilt
  if (k === 'near') u.q = []; else if (zug.length) Z = [...(fort ? [tuer(w, h), ...E] : []), ['in', u.x, u.z, u.yaw, u.y, h.id], ...zug]; /* er war dabei, den Haufen zu schieben */ else if (k === 'in') Z = h && fort ? [tuer(w, h), ...E] : []; else if (k && k !== 'go') Z = [...(h ? (fort ? [tuer(w, h), ...E] : []) : [go(u.x, u.z)]), ['in', u.x, u.z, u.yaw, h ? u.y : null, h ? h.id : 0], ...mitten];
  const H = k && k !== 'near' && abstellen(w, u, S); if (H) { S = [...H[0], ...R, ...S]; Z = [...(h ? (fort ? [tuer(w, h), ...E] : []) : [go(u.x, u.z)]), ['in', u.x, u.z, u.yaw, h ? u.y : null, h ? h.id : 0], ...H[1]]; } else S = [...R, ...S]; // Halbfertiges bleibt hier stehen, bis er wiederkommt
  u.path = null; u.wait = 0; u.q.unshift(...S, ...Z);
}

// ---------- Wohnhaus ----------
const start = (w, u) => { const b = u.inb && w.bld(u.inb); if (b) return w.idx(...w.door(b)); const n = nodeOf(w, u); return u.up || w.nav.pass(n, u.pl) ? n : w.nav.nearest(u.x, u.z, u.pl, -1, 6); };
export const kommtHin = (w, q, u) => { const a = start(w, q), b = start(w, u); return a >= 0 && b >= 0 && w.nav.reach(a, b, q.pl); }; // von Mensch zu Mensch, auch wenn einer in seiner Werkstatt oder am Brunnenrand steht
export const erreicht = (w, u, x, z) => { const a = start(w, u); return a >= 0 && w.nav.reach(a, w.idx(x, z), u.pl); };
// Jeder hat sein Haus und behält es. Neu gewählt wird nah an der Arbeit und nur, wo noch ein Bett frei ist; in der Hauptburg schläft, wer sonst keines findet
export function heim(w, u, b) {
  const gut = q => q.pl === u.pl && q.prog >= 1 && !(q.burn > 0) && houseCap(q) > 0, alt = u.heim ? w.bld(u.heim) : null; if (alt && gut(alt) && erreicht(w, u, ...w.door(alt))) return alt;
  const M = new Map(), X = b ? b.cx : u.x, Z = b ? b.cz : u.z; for (const c of w.units) if (c.heim && c !== u && c.u === 'civ' && c.pl === u.pl && c.hp > 0) M.set(c.heim, (M.get(c.heim) || 0) + 1);
  let best = null, bd = MASS.naehe; for (const q of w.blds) { if (!gut(q) || (M.get(q.id) || 0) >= houseCap(q)) continue; const d = hyp(q.cx - X, q.cz - Z) + (q.t === 'keep' ? 6 : 0); if (d < bd && erreicht(w, u, ...w.door(q))) { bd = d; best = q; } }
  if (!(alt && gut(alt))) u.heim = best ? best.id : 0; return best; // ist nur gerade das Tor zu, bleibt sein Haus sein Haus
}
// Kein Bett frei: ans Burgfeuer. Ist auch dort alles voll, legt er sich hin, wo er ist
const lager = (w, u, n) => mitmachen(w, u, w.pl[u.pl], 'feuer', n) || [['do', u.inb ? 'sit' : 'sleep', n]];

// ---------- Tagwerk ----------
const inTakten = new Map();
function schicht(b, u) {
  const k = BLD[b.t].job?.k, S = k === 'guard' ? (u.wi ? WACHE.tag : WACHE.nacht) : EIGEN[b.t] || SCHICHT[k]; if (!S) return null;
  let Z = inTakten.get(S); if (!Z) inTakten.set(S, Z = { heim: beiStunde(S.heim), auf: beiStunde(S.auf), streu: (S.streu || 0) * STD, hier: S.hier, bier: S.bier || 0 }); return Z;
}
const AUSSEN = new Set([...Object.keys(DIENSTE), 'fisher', 'forester', 'hunter']);
const IMGRIFF = new Set(['load', 'drop', 'pile', 'pileup', 'st', 'stell', 'kipp']); // der eine Takt, in dem die Last wechselt
// Welcher Teil des Tages ist Arbeitszeit? Ohne Nachtruhe, Heimweg und Mittag. Für die Ertragsangaben der Oberfläche
export function werkzeit(t) { const S = EIGEN[t] || SCHICHT[BLD[t].job?.k]; if (!S?.auf) return 1; const nacht = rund(beiStunde(S.auf) - beiStunde(S.heim)); return 1 - (nacht + (S.hier ? 30 : 150) + (GEWERKE[t]?.mittag || !MAHL.ohne.has(BLD[t].job?.k) && SPOTS[t]?.idle?.length ? RAST.mal : 0)) / SEASON; }
const ACKER = new Set(['sow', 'hacken', 'ernten']); // geht nicht unter Schnee
const drinnen = (w, u) => { const b = u.inb && w.bld(u.inb); return !!b && BLD[b.t].walk === 'block'; };
// Wer jetzt gebraucht wird, legt sich nicht hin: Löschleute bei Feuer, die Heilerin bei Kranken
const wach = (w, u, b) => { const k = BLD[b.t].job.k; return (k === 'clean' && (u.carry === 'waste' || w.waste.some(h => h.pl === u.pl))) || (k === 'fire' && w.blds.some(q => q.burn > 0 && q.pl === u.pl)) || (k === 'heal' && w.pl[u.pl]?.sick > 0); };
const schenkt = (w, u) => w.blds.some(q => q.t === 'inn' && q.pl === u.pl && q.ale > 0.1 && q.ws?.length && hyp(q.cx - u.x, q.cz - u.z) < MASS.bier);
const GRIFFENDE = new Set(['load', 'drop', 'pile', 'stell', 'pileup', 'store', 'ale']); // dauern einen Takt und gehören zum Heben oder Absetzen davor
// Takte bis nach Hause. Gerechnet wird der wirkliche Weg, sobald er zählt: Um einen Felsrücken herum ist er dreimal so weit wie die Luftlinie
function heimweg(w, u, h, ph, von) {
  const [x, z] = w.door(h), luft = Math.min(200, hyp(x - u.x, z - u.z) * 7.4 + 8); if (luft < 40 || !liegt(rund(ph + luft * 3), von, rund(von + 700))) return luft; const d = bisTuer(w, h, u.pl)(start(w, u)); return Math.max(luft, Math.min(400, d * 7));
}
// Kacheln Weg vom Betrieb nach Hause, wenn es dorthin zu weit ist und er in der Kammer am Betrieb schlafen kann, sonst 0
const kammer = (w, u, b, h) => { if (!h || h === b || !hatDach(b)) return 0; const d = bisTuer(w, h, u.pl)(w.idx(...w.door(b))); return d > MASS.kammer ? Math.min(60, d) : 0; };
const NICKERCHEN = 150; // für weniger spannt niemand mehr aus
export function tagwerk(w, u, b) {
  // Erst die Treppe oder das Tor verlassen. Nur von einem festen Platz aus
  // kennt der Betrieb den sicheren Hin- und Rückweg zur Pause.
  if (u.q[0]?.[0] === 'in' && u.q[0][5] === b.id && SPOTS[b.t]?.weg) return;
  const k = u.q[0]?.[0]; if (k === 'hide' || imGriff(u) || mittendrin(u) || imZug(w, u)) return; if (k === 'in' && u.q[0][5] && u.inb !== u.q[0][5]) return; /* auf der Schwelle: erst ganz hinein, sonst fände er von dort keinen Weg mehr */ if (GRIFFENDE.has(k)) return; /* mitten im Griff: Käme er morgens an genau diese Stelle zurück, läge ihm die Last aus dem Nichts in der Hand */ const H = himmel(w);
  if (u.pauseT > w.t) { if (u.q.length) return; u.pauseT = 0; u.pause = ''; } // der Plan ist geplatzt, neu überlegen
  if (H.sturm) { if (k === 'go' && !u.path && drinnen(w, u)) { if (insTrockene(w, u, b)) return; u.wait = w.t + 15 + u.id % 9; setAnim(w, u, 'idle'); } else if ((!u.q.length || (w.t + u.id) % 4 === 0) && !drinnen(w, u)) unterstand(w, u, b); return; }
  const G = gewerkVon(w, b), werk = !!(G?.rollen?.length || G?.phasen) && (u.inb === b.id || AUSSEN.has(b.t)); /* AUSSEN: Sie haben auch im Wald, am Ufer und am fremden Brunnen etwas in der Hand */ if (u.q.length && (w.t + u.id) % 6 && !(werk && beginnt(u))) return; /* wer nur wartet, wird alle 22 Takte geweckt: Jeder zweite bekäme sonst nie Feierabend */ if (H.schnee && b.ph < 2 && k === 'do' && ACKER.has(u.q[0][1])) u.q = u.q.filter((s, i, Q) => !(s[0] === 'do' && ACKER.has(s[1])) && !(s[0] === 'in' && ACKER.has(Q[i + 1]?.[1]))); // es fängt an zu schneien: Saatgut einpacken
  const Z = H.ph < 0 ? null : schicht(b, u); if (!Z || rast(w, u, b, H, k)) return;
  const von = Z.heim + (hash2(u.id, 3, 1) - 0.5) * Z.streu, auf = rund(Z.auf + hash2(u.id, 5, 1) * Z.streu * 0.7), nacht = liegt(H.ph, von, auf); if ((!nacht && !liegt(rund(H.ph + 360), von, auf)) || wach(w, u, b)) return; // bis dahin ist es noch weit
  const T = schrittVon(w, u), spaet = T && T.k < 4000 && T.k % 100 === 0 && G.feierabend || 0; if (T?.s.zuende) return; // die Milch kommt noch an den Kessel. Ein neuer Gang fängt nur an, wenn er noch fertig wird
  const h = Z.hier ? b : heim(w, u, b), fern = Z.hier ? 0 : kammer(w, u, b, h); let Hs = fern ? b : h, n = noch(w, auf) + (G?.fest ? 0 : fern * 6); const hin = fern ? Math.min(200, fern * 7.4 + 8) : !Hs || (Hs === b && u.inb === b.id) ? 0 : heimweg(w, u, Hs, H.ph, von); /* in der Kammer schläft er so viel länger, wie er sonst liefe: Der Ertrag bleibt derselbe. Nicht auf dem Weizenfeld: Dort wartet der Binder auf den Mäher */ if (nacht && n < 60 + hin * 2) { if (u.kind !== 'oxcart' || n < NICKERCHEN || !hatDach(b)) return; Hs = b; } // lohnt sich nicht mehr. Der Fuhrmann, den die letzte Fuhre aufgehalten hat, schläft dann in der Kammer am Posten, statt die Nacht durchzufahren
  const zt = noch(w, beiStunde(MASS.zeche) + (u.id % 7) * 9), durst = Z.bier && !nacht && zt > 70 && zt < 520 && hash2(u.id, Math.floor((w.t + UHR.versatz) / SEASON), 7) < Z.bier && schenkt(w, u) ? MASS.durst : 0; // wer heute einkehrt, macht früher Schluss
  const soweit = nacht || liegt(rund(H.ph + hin + durst + spaet), von, auf);
  if (werk) { // Was er in der Hand oder in der Glut hat, macht er fertig. Was bis tief in die Nacht dauern würde, fängt er gar nicht erst an: Er hört dort auf, wo es dem Feierabend am nächsten kommt
    const rest = bisFrei(w, u, b), seit = d => { const n = rund(H.ph + hin + d - von); return n > SEASON / 2 ? n - SEASON : n; }; if (soweit) { if (rest > 0 && seit(0) + rest <= MASS.spaet * 1.3) return; } /* der Durst wartet, bis das Stück fertig ist */ else { const vor = -seit(durst), ueber = !rest && beginnt(u) ? bisFrei(w, u, b, 1) - vor : 0; if (ueber <= 0 || ueber < vor && ueber <= MASS.spaet) return; }
  } else if (!soweit) return;
  if (u.carry && !ZWISCHEN.has(u.carry) && !/^(full|nostore)/.test(b.why || '') && !liegt(rund(H.ph - 45), von, auf)) return; // was man trägt, bringt man noch weg. Vor einem vollen Lager wartet nachts niemand
  if (BLD[b.t].job.k === 'fire' && (u.carry === 'bucket' || u.carry === 'loescheimer')) return; // der Löscheimer kommt erst an seinen Platz
  if (u.inb === b.id && (k === 'in' || IMGRIFF.has(k) || k === 'do' && /^(heb|setz)$/.test(u.q[0][1]) && u.q[0][2] < u.q[0][5] && !(werk && beginnt(u))) && G?.neben) return; // zwischen zwei Plätzen erst ankommen, mitten im Griff erst zugreifen
  const p = w.pl[u.pl], bier = durst ? (H.nass || H.schnee ? null : mitmachen(w, u, p, 'schank', zt, Hs)) || mitmachen(w, u, p, 'schankstube', zt, Hs) : null; // draußen auf der Bank, bei Regen, Schnee oder Gedränge in der Stube
  if (durst && !bier && !liegt(rund(H.ph + hin + spaet), von, auf)) return; // kein Platz im Wirtshaus: dann wird weitergearbeitet
  if (Hs === b && b.ws.some(id => id !== u.id && w.unit(id)?.q.some(o => o[0] === 'hide' && Math.abs(o[2] - w.t - n) < 12))) n += 12; // morgens treten sie einer nach dem anderen aus der Tür
  unterbrich(w, u, [...ausspannen(w, u, b), ...(bier || []), ...(Hs ? insHaus(w, Hs, w.t + n, 0, bier || fern /* zur Kammer am Hof geht er durchs Tor: Von Beet, Weide und Kessel führt sonst kein Weg zur Tür */ ? 0 : u.inb, u) : lager(w, u, n))]); u.pause = bier ? 'schenke' : 'schlaf'; u.pauseT = w.t + n;
}

// ---------- Mittag ----------
// Die Belegschaft setzt sich auf den Ruheplatz ihres Betriebs, isst und trinkt einen Schluck. Betriebe im Regiebuch haben dafür ihren eigenen Ablauf (mittag() in gewerk.js), beide teilen sich den Merker u.tw
function rast(w, u, b, H, k) {
  if (H.nass || H.schnee || u.carry || u.inb !== b.id || u.inside || u.siteJob || b.site || b.burn > 0 || u.scare > w.t || MAHL.ohne.has(BLD[b.t].job?.k) || gewerkVon(w, b)?.mittag) return false; const L = (SPOTS[w.pl[b.pl]?.bauweise + ':' + b.t] || SPOTS[b.t])?.idle; if (!L?.length) return false;
  const tag = Math.floor((w.t + UHR.versatz) / SEASON), tw = Math.floor((u.tw || 0) / 8) === tag ? u.tw : tag * 8, h = MAHL.um[b.t]; if (tw & 2) return false;
  const von = beiStunde(h ?? RAST.von), ab = von + hash2(b.id, tag, 5) * Math.max(0, beiStunde(h ? h + 1 : RAST.bis) - von - RAST.mal) + Math.floor(u.wi / L.length) * (RAST.mal + 10); // mehr Leute als Plätze: Die Übrigen essen danach
  if (H.ph < ab || H.ph > ab + 260 || (k === 'do' && u.q[0][2] > 8 && H.ph < ab + 150)) return false; // erst den Handgriff zu Ende bringen
  let p = null; for (let i = 0; i < L.length && !p; i++) { const q = spotWorld(w, b, L[(u.wi + i) % L.length]); if (!w.some(q[0], q[1], 0.45, c => c !== u && !c.path && !c.inside && !c.under)) p = q; } if (!p) return false; /* da steht noch einer vom letzten Regen: gleich noch einmal nachsehen */ const a = p[2], weg = Math.ceil(hyp(p[0] - u.x, p[1] - u.z) * 6);
  // Den Handgriff, der gleich fertig ist, bringt er zu Ende und steht dann auf. Mitten im Pflücken aufgehört, hinge der Apfel wieder am Baum. Liegt danach etwas zum Aufnehmen da, bückt er sich nach der Pause danach
  const rest = k === 'do' && u.q[0][2] <= 8 ? u.q.shift() : null; if (rest && GRIFFENDE.has(u.q[0]?.[0])) u.q.unshift(['do', 'heb', GRIFF / 2, null, null, GRIFF]);
  unterbrich(w, u, [['in', p[0], p[1], a, p[4], b.id], ['do', 'sit', RAST.sitz, a], ['do', 'sitzbrot', RAST.brot, a], ['do', 'sitzkrug', RAST.krug, a], ['do', 'idle', RAST.auf, a]]); if (rest) u.q.unshift(rest); u.tw = tw | 2; u.pause = 'mahl'; u.pauseT = w.t + RAST.mal + weg + (rest?.[2] || 0); return true;
}

// ---------- Wetter ----------
const OFFEN = new Set(['quarry', 'ironmine', 'pitchery', 'well', 'stage', 'tourney', 'maypole', 'fountain', 'statue', 'shrine', 'stocks', 'cage', 'dungeon', 'bannerpole', 'pond', 'camp', 'siegetent', 'kennel']); // haben kein Dach, unter das man treten kann
export const hatDach = b => { const d = BLD[b.t]; return b.prog >= 1 && !b.att && !(b.burn > 0) && !OFFEN.has(b.t) && (d.walk === 'block' ? d.cat !== 'castle' || b.t === 'keep' : !!DRIN[b.t]); };
// Wer im eigenen Hof fertig ist und bei Sturm nicht hinaus kann, steht nicht mit der Ware im Regen: Er geht mit ihr ins Haus und wartet dort (drinbleiben() in regung.js)
function insTrockene(w, u, b) {
  if (u.inb !== b.id || !hatDach(b) || !gewerkVon(w, b)?.neben) return false; u.path = null; u.wait = 0; u.q.unshift(...insHaus(w, b, w.t + 40 + u.id % 30, 0, b.id, u), ['in', u.x, u.z, u.yaw, u.y, b.id]); u.pause = 'wetter'; u.pauseT = w.t + 90; return true;
}
function unterstand(w, u, b) {
  if (u.kind === 'oxcart') return; // der Ochse bleibt im Joch, der Karren passt unter kein Dach
  let best = null, bd = MASS.dach; for (const q of w.blds) { if (q.pl !== u.pl || !hatDach(q)) continue; const [x, z] = w.door(q), d = hyp(x - u.x, z - u.z) - (q === b ? 4 : 0); if (d < bd && erreicht(w, u, x, z)) { bd = d; best = q; } }
  if (!best) return; unterbrich(w, u, insHaus(w, best, w.t + 40 + u.id % 30, 1.3, u.inb)); u.pause = 'wetter'; u.pauseT = w.t + 90; // wie lange, entscheidet sich an der Tür: drinbleiben() in regung.js
}
// Auf verschneitem Acker wird weder gesät noch gehackt. Dann ist Zeit für die Scheune: dreschen, flicken, Holz machen, genauso lange wie sonst draußen
export function scheune(w, u, b, enter, n) {
  const L = SCHEUNE[b.t] || SPOTS[b.t]?.work; if (!L?.length) return false; const k = u.wi + w.rng.int(L.length), P = L.map((s, i) => { const q = L[(k + i) % L.length]; return [q, spotWorld(w, b, q)]; }), voll = ([, p]) => b.ws.some(id => { const q = id !== u.id && w.unit(id), o = q && q.q.slice(0, Math.max(0, q.q.findIndex(o => o[0] === 'do'))).findLast(o => o[0] === 'in') /* wohin er unterwegs ist, nicht der nächste Zwischenpunkt */, [x, z] = o ? [o[1], o[2]] : q ? [q.x, q.z] : [1e9, 0]; return hyp(x - p[0], z - p[1]) < 0.3; }), [s, p] = P.find(q => !voll(q)) || P[0]; // zwei an derselben Stelle ständen ineinander
  const G = s[5] && gewerkVon(w, b); u.q.push(...enter, ...(G?.platz[s[5]] ? weg(w, u, b, G, enter.length ? 'tor' : woBin(w, u, b, G) || 'sense' /* irgendwo am Rand */, s[5]) : [['in', p[0], p[1], p[2], p[4], b.id]]), ['do', s[3], Math.max(1, Math.round(n))]); return true;
}
