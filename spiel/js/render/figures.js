// Figuren und Tiere: ein Aufruf add() je Figur und Bild, gezeichnet wird instanziert (eine Gruppe je Figurenart, Werkzeug und Last).
// Bewegungen liegen als Knochenmatrizen in einer Fliesskomma-Textur, der Vertex-Shader mischt zwei Einzelbilder (figures/skin.js).
//
//   const figs = new FigureView(scene, { heightAt });      heightAt(x, z) optional: Tiere und Liegende passen sich dem Hang an
//   figs.begin(); figs.add('baker', x, y, z, yaw, ANIM.walk, t, { team, carry, seed, scale, fade, id }); figs.end();
//
// yaw 0 blickt nach +z, PI/2 nach +x. t = Sekunden seit Beginn der Bewegung. fade 0 = sichtbar, 1 = verschwunden.
// o.gruss = 1: er hebt im Stehen, Gehen oder Laufen die rechte Hand und winkt, solange er nichts traegt
// o.trage, o.tief, o.bleibt, o.fest, o.lang, o.wz, o.dazu: laufender Griff (js/render/handgriff.js)
// o.fassung = welche der Fassungen einer Figur mit wahl: 1 (geschorenes Schaf), sonst entscheidet seed
// o.tracht = Name der Tracht, wenn der Bauherr gebackene Figuren hat (ladeTrachten), sonst weglassen
// o.style = 0 landlaeufig, 1 oder 2 = Kampfstil der Truppe (js/data/drill.js, Bewegungen in figures/stile.js)
// o.rank = 1..3 zeichnet das Rangabzeichen der Truppe mit (gebackene Figuren: figures/rangnetz.js, alte: figures/abzeichen.js)
// Detailstufen: vier je Gruppe, gewaehlt je Figur nach ihrer Bildhoehe (STUFE), mit Spielraum gegen Flackern und kurzem Ueberblenden im Punktraster.
// Schatten wirft das naechstgroebere Netz (eigene Ebene SCHATTEN, die nur die Schattenkamera sieht). Grobe Netze rechnet figures/grob.js nach und nach in Bildpausen.
// Freiwillig: o.id (Zahl, eindeutig je Figur) schaltet weiche Uebergaenge zwischen Bewegungen und schlupffreie Schritte ein (Weg wird mitgezaehlt).
// Eigenheit je Figur, alles aus o.seed: Fassung (mehrere Bewegungen je Eintrag in HUMAN oder clips, die Figur behaelt ihre), Tempo (streu an der Bewegung: Anteil, um den Schleifen je Figur schneller oder langsamer laufen),
// Versatz der Schleife und Spielplan (spiel an der Bewegung: Abschnitte, die ohne Naht aneinander anschliessen, je Figur in eigener Folge und mit eigenem Einstieg; figures/stehen.js).
// takt an der Bewegung: Einzelbilder liegen ungleich dicht (dort mehr, wo etwas geschieht), add() rechnet die Zeit um.
// eigen an der Bewegung: Ausholen und Nachschwingen liegen je Figur und je Schlag anders, die Treffer nicht.
// Der Ton fragt animInfo() ohne seed (js/audio/bildklang.js): Fassungen einer Bewegung mit hit brauchen gleiche Dauer und gleiche Trefferzeit, und streu wirkt nur auf Schleifen ohne hit.
import * as THREE from '../../lib/three.webgpu.js';
import { ANIMS, ANIM, KINDS, CARRY, ERSATZ } from '../data/kinds.js';
import { ABZEICHEN, RANG } from './figures/abzeichen.js';
import { rangNetz } from './figures/rangnetz.js';
import { UNITS } from '../data/units.js';
import { parteiNr, ClipBank, makeFigureMaterial, mischTafel, STRIDE } from './figures/skin.js';
import { Karrenraeder } from './figures/karrenrad.js';
import { angelbild } from './figures/schwimmer.js';
import { auffangen } from './figures/jonglieren.js';
import { handelsgriff } from './figures/handel.js';
import { wildInHand, zeigeWild } from './figures/jagd.js';
import { Arbeitsposen } from './figures/arbeitsposen.js';
import { Weiche, Tafel, DYN, winkel } from './figures/uebergang.js';
import { FigMesher } from './figures/mesh.js';
import { J, NB, HAND, pose, solve } from './figures/rig.js';
import { mass, zieh } from './figures/altmass.js';
import { CLIPS } from './figures/clips.js';
import { spielmannUmhang } from './figures/laute.js';
import { GRIFFE } from './figures/geraet-griffe.js';
import { RAST, RAST_DING, rastClip } from './figures/rast.js';
import { BAUGANG, BAUWERK, BAUZEUG } from './figures/arbeit-bau.js';
import { PEOPLE, AUSRUESTUNG } from './figures/people.js';
import { TROOPS } from './figures/troops.js';
import { BEASTS, bakeBeast } from './figures/beasts.js';
import { PROPS, LOADS } from './figures/props.js';
import { FECHT, STILE, SCHLAG } from './figures/kampf.js';
import { DINGE, TEILE } from './figures/dinge.js';
import { grob } from './figures/grob.js';
import { GEBACKEN, ANSICHTEN, setzeNetze, melde } from './figures/gebacken.js';
import { zucke } from './figures/kampffolgen.js';
import { weichen, GEFECHT, WAFFEN } from './figures/gefecht.js';
import { einreihen } from './figures/soldat-reihe.js';
import { ruehrtEuch } from './figures/soldat-ruhe.js';
import { marschiert, weichtBang } from './figures/soldat-marsch.js';
import { FUSSMANN, HAUPT, schnittVon } from './figures/fernbild.js';
import { reiterei, Reiterei, wuchs } from './figures/reiterei.js';
import { ausForm, ausStoff, GERAET } from './figures/zuordnen.js';
import { Fussschatten } from './figures/fussschatten.js';
import { Fernschatten } from './fernschatten.js';
import { stoffeLaden } from './figures/stoffstapel.js';
import { VOLK, PAKETE, FRAU, MANN } from '../data/tracht.js';
import { GRIFF } from '../data/gewerke.js';

const DEF = { ...PEOPLE, ...TROOPS, ...BEASTS }, WHITE = [0.8, 0.8, 0.8], NONE = {}, KEEP = () => {};
// Zufall aus dem seed einer Figur, 0 bis 1, je Zweck k ein eigener. Gut durchgemischt: Mit seed mal Zahl liefen Figuren im Gleichschritt, deren seeds zufaellig um ein passendes Stueck auseinanderlagen
const wirr = (seed, k) => { let h = Math.imul((seed * 16777216) | 0, 0x9E3779B1) ^ Math.imul(k + 1, 0x85EBCA6B); h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); h = Math.imul(h ^ (h >>> 12), 0x297A2D39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
// Zwischen zwei Treffern hat jeder sein eigenes Tempo, bei jedem Schlag ein wenig anders: Er holt laenger aus oder schwingt laenger nach. Anfang, Ende und Treffer bleiben auf der Zeit, z = Nummer des Durchgangs
const eigenheit = (e, u, seed, z) => { const H = e.fest; let i = 1; while (u > H[i]) i++; const l = H[i] - H[i - 1], x = (u - H[i - 1]) / l, q = x * (1 - x); return H[i - 1] + l * (x + e.eigen * (2 * wirr(seed, 11 + i + 7 * z) - 1) * 16 * q * q); };
// Zeit → Einzelbild bei ungleich dichten Bildern: K = [Zeit, Bild, Zeit, Bild, …] als Anteile von 0 bis 1, dazwischen gerade (figures/stehen.js, dicht())
const imTakt = (K, u) => { let i = 2; while (u > K[i]) i += 2; return K[i - 1] + (u - K[i - 2]) * (K[i + 1] - K[i - 1]) / (K[i] - K[i - 2]); };
// View-only animations follow the simulation's animation IDs.
const MEHR = ['steig', 'haeng', 'seil', 'haken', 'stemm', 'jog', 'sturzR', 'sturzQ', 'sturzL', 'sturzW', 'slashStep', 'highPike', 'hewDraw', 'slashBind', ...GRIFFE, ...RAST, ...BAUWERK, ...Object.keys(BAUGANG)];
// Uebergaenge zwischen Bewegungen (figures/uebergang.js): Dauer in s. Was trifft oder getroffen wird, geht schneller. FERN = Bildhoehe in Geraetepixeln, unter der niemand mehr einen Uebergang sieht
MEHR.push('bwHeben', 'bwZug', 'bwRichten', 'bwWaffe', 'bwKlinge'); // Bresche flicken (figures/arbeit-bohlwerk.js)
MEHR.push('dHueft', 'dStirn', 'dArme', 'dHimmel', 'dLehn'); // zivile Mikro-Idles (nur Darstellung, figures/clips.js)
export const UEBER = Float32Array.from(ANIMS.concat(MEHR), a => /^(flinch|parry)/.test(a) ? 0.12 : /^(slash|stab|smash|hew|feat|shoot|xshoot|throw|fall)/.test(a) ? 0.18 : 0.32), FERN = 26, STOSS_W = 11, STOSS_V = 0.46 * STOSS_W * Math.E, STOSS_MAX = 0.5, OHNE = [], SEIT = Uint8Array.from(ANIMS, a => /^(rueck|seit)/.test(a) ? 1 : 0); // SEIT: geht mit Absicht nicht der Nase nach
// Weitester Ausschlag, den die Feder aus dem Stoss von hier an noch erreicht: l, v Neigung, a, b Tempo (federe). Der Weg ist (A + C t) e^(-Wt), der Gipfel liegt, wo die Ableitung des Betrags verschwindet
export const gipfel = (l, v, a, b) => { const W = STOSS_W, p = a + W * l, q = b + W * v, C = p * p + q * q, A = l * l + v * v, m = l * p + v * q; if (C < 1e-9) return Math.sqrt(A); const h = C - 2 * W * m, D = h * h - 4 * W * C * (W * A - m); if (D <= 0) return Math.sqrt(A); const t = (h + Math.sqrt(D)) / (2 * W * C); if (t <= 0) return Math.sqrt(A); const x = l + p * t, y = v + q * t; return Math.max(Math.sqrt(A), Math.sqrt(x * x + y * y) * Math.exp(-W * t)); };
// Bewegung → Grundfassung fuer Menschen. Mehrere Eintraege = Fassungen, die Figur waehlt nach ihrem Zufallswert (bei zweien: ab 0,5 die zweite)
const da = a => CLIPS[a] || !ERSATZ[a] ? a : da(ERSATZ[a]), HUMAN = Object.fromEntries(ANIMS.map(a => [a, da(a)])); Object.assign(HUMAN, { carry: 'carryF', gallop: 'run', fall: ['fallA', 'fallB'], dead: ['deadA', 'deadB'], talk: ['talk', 'talk2'], schimpfen: ['schimpfen', 'schimpfen2'], sitzred: ['sitzred', 'sitzred2'] });
for (const a of ANIMS) if (HUMAN[a] === a && CLIPS[a + '2'] && (CLIPS[a].hit !== undefined || a === 'shear') && !/^(slash|smash|hew)/.test(a)) HUMAN[a] = [a, a + '2']; // zweite Fassung eines Handgriffs (arbeit-griff.js)
const MOUNTED = Object.fromEntries(ANIMS.map(a => [a, 'idleKn'])); // Ritter bleiben im Sattel
// Werkzeuge, die nur bei bestimmten Bewegungen in der Hand liegen
const TOOLS = { chop: ['axe'], saw: ['bowsaw'], hammer: ['hammer'], dig: ['spade'], pick: ['pickaxe'], sow: ['hoe'], reap: ['scythe'], pluck: ['basket'], milk: ['milking'], shear: ['shears'], stir: ['paddle'], sew: ['sewing'], fish: ['rod'], pour: ['pail'], sit: ['stump'], drink: ['mug'], bless: ['book'], sweep: ['broom'], juggle: ['balls'], lute: ['lute'], eat: ['loaf'], aim: ['bow'], shoot: ['bow'], xload: ['crossbow'], xshoot: ['crossbow'], throw: ['rock'], slash: ['cudgel'], stab: ['cudgel'], smash: ['cudgel'], block: ['cudgel'], mauern: ['quader', 'hammer'],
  sitzbrot: ['stump', 'loaf'], sitzkrug: ['stump', 'mug'], sitzred: ['stump'], sitzhorch: ['stump'], sitzwarm: ['stump'], sitzklatsch: ['stump'], brechen: ['pickaxe'], schieben: ['haken'], tauchen: ['pail'], seilziehen: ['seil'], binden: ['garbe'], pruefen: ['werkstueck'], ernten: ['messer', 'krautkopf'], dreschen: ['flegel'], schoepfen: ['pail'], stampfen: ['stoessel'], wetzen: ['wetzstein'], hacken: ['hoe'], schaben: ['scraper'] };
const WALKERS = { idle: 'hold', walk: 'carry', run: 'haste', carry: 'carry', heb: 'heb', setz: 'setz' }; // in diesen Bewegungen sieht man die Last
// Griff mit Last: bis es hebS, hebB … gibt, geht vorn und auf dem Ruecken der Griff der leeren Hand, Schulter, Eimer und Joch bleiben in der Trage
const hoehe = (C, m, h) => (h < 0.38 && C[m + 'M']) || (h > 0.55 && C[m + 'L']) || C[m + 'T']; // Fassung nach der Zielhoehe
const AMARM = g => g.arm === 1;
const mitLast = (a, m) => CLIPS[WALKERS[a] + m] ? WALKERS[a] + m : m === 'F' || m === 'B' ? da(a) : 'hold' + m;
export const EXTRA = Object.fromEntries(MEHR.map((a, i) => [a, ANIMS.length + i]));

// ---------- Detailstufen (docs/KUNST.md, Abschnitt 9) ----------
// Obergrenze fuer alle Figuren samt Schatten (docs/KUNST.md, Abschnitt 9). Wird es mehr, wechseln die Stufen nach und nach frueher, hoechstens 1,8-mal so frueh, damit nahe Figuren nicht klobig werden. RAND = Einheiten neben dem Bild, ab denen eine Figur hoechstens Stufe 2 bekommt
const BUDGET = 7.2e5, RAND = 2;
export const STUFE = [220, 90, 35]; // Bildhoehe in Geraetepixeln: darunter gilt die naechstgroebere Stufe
const ZIEL = { mensch: [1e9, 2200, 700, 250], ross: [1e9, 2600, 900, 300], tier: [1e9, 1100, 450, 160], ding: [1e9, 400, 140, 50] }, SPIEL = 0.08, WECHSEL = 0.28, SCHATTEN = 1;

// ---------- gebackene Figuren (Netzwerkzeug F3) ----------
// await ladeTrachten('orden') laedt assets/figuren/orden.mkf, uebersetzt die Stoffnummern (figures/stoffe.js) und setzt jedes Netz unter seinem Namen ein, auch in laufenden Ansichten.
// ruhig = true: mitten in der Partie, je Netz ein Bild Pause, die Geometrien entstehen danach in Bildpausen
// Namen: 'swordsman' ersetzt das Netz fuer alle. 'swordsman@orden' gilt nur fuer add(…, { tracht: 'orden' }), so stehen mehrere Bauherren auf einer Karte. '#0', '#1', … dahinter sind Varianten.
// Fehlt ein Netz, gilt das alte aus troops.js, people.js oder beasts.js. Kommt nur eine Stufe, rechnet das Spiel die groben nach.
// setzeNetze() nimmt fertige Netze im Eckenformat von mesh.js: je Stufe { f, u, idx }, f = Float32Array (Ort, Normale, uv), u = 12 Byte je Ecke (fcol, fskin, faux). null nimmt sie wieder heraus.
export { setzeNetze };
export async function ladeTrachten(name, ruhig = false) { const { ladePaket } = await import('./figures/netz.js'), k = await ladePaket(name), L = k.netze.map(N => N.name); for (const N of k.netze) { GEBACKEN.set(N.name, N.stufen.map(ausStoff)); if (ruhig) await new Promise(ok => setTimeout(ok, 0)); } melde(L); if (ruhig) for (const v of ANSICHTEN) v.rest = true; return L; }

// ---------- gemeinsame Bank: alle Bewegungen einmal backen, von allen FigureViews geteilt ----------
const REIHEN = []; // gebackene Bewegungen in der Reihenfolge ihrer Zeilen
export function clipAn(row) { for (const r of REIHEN) if (row >= r.row && row < r.row + r.n) return r; return null; } // welche Bewegung zeigt eine Figur gerade? row = mem.row, samt Hinken, Flucht und Schulen
// Spielstart und synchrone Verbraucher teilen sich dieselbe Vorbereitung.
// Nur zwischen fertig berechneten Figuren wird die Arbeit unterbrochen.
let BANK = null, aufbau;
function bankSchritt() {
  if (BANK) return false;
  aufbau ||= baueBank();
  if (!aufbau.next().done) return true;
  aufbau = null;
  return false;
}
function bank() {
  while (bankSchritt()) { /* Ohne Ladebild die Tafel unmittelbar fertigstellen. */ }
  return BANK;
}
function* baueBank() {
  const b = new ClipBank(), clip = new Map();
  const alt = mass(J, HAND); // null, solange das Geruest das alte Mass hat (figures/altmass.js)
  const human = id => { let r = clip.get(id); if (!r) { const c = CLIPS[id]; if (!c) throw new Error('Bewegung fehlt: ' + id); if (c.spiel) r = spielplan(c); else { r = { id, n: c.n, loop: c.loop, dur: c.dur, ross: c.ross || null, arm: c.arm || 0, gait: (c.gait || 0) * (alt && !c.neu ? alt.bein : 1), v: c.v, hit: c.hit, hits: c.hits, takt: c.takt || null, streu: c.streu || 0, eigen: c.eigen || 0, flink: c.flink || 0, weg: c.weg || null, row: b.bake(c.n, c.loop, (u, out, off) => { const p = pose(); p.arm = c.arm || 0; c.f(p, u); if (!c.neu) zieh(p, alt); solve(p, out, off); }) }; REIHEN.push(r); } clip.set(id, r); } return r; };
  // Spielplan: je Fassung eine Liste von Abschnitten. Jeder Abschnitt ist eine einmalige Bewegung, sein letztes Bild ist das erste des naechsten. '*' vor dem Namen = hier darf eine Figur einsteigen, an beliebiger Stelle des Abschnitts (ab = [Beginn, Dauer, …]). Gebacken werden nur die Abschnitte, die Formel der Bewegung selbst bleibt fuer abgeleitete Haltungen
  const spielplan = c => { const ohne = x => x.replace('*', ''), P = c.spiel.map(L => { const S = L.map(x => human(ohne(x))), t0 = new Float64Array(S.length + 1), ab = []; S.forEach((q, i) => { if (L[i][0] === '*') ab.push(t0[i], q.dur); t0[i + 1] = t0[i] + q.dur; }); return { len: S.length, row: Int32Array.from(S, q => q.row), n: Int32Array.from(S, q => q.n), takt: S.map(q => q.takt), t0, dur: t0[S.length], ab: Float64Array.from(ab.length ? ab : [0, 0]) }; }); return { ...human(ohne(c.spiel[0][0])), id: c.id, loop: true, hit: undefined, hits: undefined, takt: null, dur: P[0].dur, streu: c.streu || 0, spiel: P }; };
  // Treffer nach Richtung: ueber die Treffergeste der Figur kommt der Stoss. Reiter bleiben bei ihrer Geste
  const richten = (map, reiter) => { const g = map.flinch; for (const [a, s] of [['flinchL', 'L'], ['flinchR', 'R'], ['flinch', 'V']]) { const id = s === 'V' && CLIPS[g].neu ? g : g + s; if (!reiter && !CLIPS[id]) CLIPS[id] = zucke(CLIPS[g], s, p => zieh(p, alt)); map[a] = reiter ? g : id; } };
  // In der Reihe gehen: aus der Kampfhaltung der Truppe oder der Schule. Volk, Reiter und Tiere gehen rueckwaerts mit ihrem Schritt, der dann rueckwaerts laeuft (rev), und seitwaerts wie immer
  const reihe = map => { for (const a of GEFECHT) { const id = map.guard + a; CLIPS[id] ||= weichen(CLIPS[map.guard], a, p => zieh(p, alt)); map[a] = id; } };
  const M = { ziehen: p => zieh(p, alt), bein: alt ? alt.bein : 1 }; ruehrtEuch(CLIPS); // Rührt euch (figures/soldat-ruhe.js)
  const LAGEN = einreihen(CLIPS, { FECHT, STILE, TROOPS }, M.ziehen); // Deckung im Glied: vorn, hinten, wankt (figures/soldat-reihe.js)
  const kinds = {};
  for (const id in DEF) {
    const d = DEF[id], A = new Array(ANIMS.length).fill(null), C = {}, spd = d.spd || UNITS[id]?.spd || 1.75;
    const entry = (c, props, slope, k = 1) => ({ row: c.row, n: c.n, loop: c.loop, dur: c.gait ? c.gait / ((c.v || spd) * k) : c.dur, rate: c.gait ? (c.v || spd) * k / c.gait : 1 / c.dur, gait: c.gait, hit: c.hit, hits: c.hits, sync: !c.loop || c.hit !== undefined, props: props || null, slope: slope || 0, arm: c.arm || 0, alt: null, takt: c.takt || null, streu: c.streu || 0, eigen: c.eigen || 0, flink: c.flink || 0, fest: c.eigen ? [0, ...(c.hits || [c.hit]).map(h => h.length ? h[0] : h), 1] : null, weg: c.weg || null, spiel: c.spiel || null, ross: c.ross ? ANIM[c.ross] : -1, lage: null, spearFrom: null, settle: null });
    if (d.beast) { const set = bakeBeast(b, d); ANIMS.forEach((a, i) => { A[i] = entry(set[a] || set[a.replace(/\d$/, '')] || (a.startsWith('fall') ? set.fall : a.startsWith('flinch') ? set.flinch : null) || set.idle, d.props?.[a], 1); }); MEHR.forEach(() => A.push(A[0])); }
    else {
      const map = { ...(d.ride ? MOUNTED : HUMAN), ...d.clips }; map.guard = map.parry = map.flinch = map.block; map.hew = map.hew2 = map.feat = map.slash; map.salute = map.idle; map.flinch = { block: 'flinch', blockTh: 'flinchTh', blockPk: 'flinchPk' }[map.block] || map.block; Object.assign(map, FECHT[id]); richten(map, d.ride); const fuss = TROOPS[id] && !d.ride; for (const a of GEFECHT) map[a] = map.walk; if (fuss) reihe(map); const waffe = WAFFEN.find(s => map.idle === 'idle' + s) || 'O'; for (const a of ['flucht', 'hinken', 'torkeln', 'jubel']) map[a] = d.ride ? map[{ flucht: 'gallop', jubel: 'idle' }[a] || 'walk'] : a + (a === 'flucht' && spd < 1.75 ? 'S' : '') + waffe; /* schwer geruestet: kurzer Fluchtlauf */ map.stemmen = CLIPS['stemmen' + waffe] ? 'stemmen' + waffe : map.guard; if (map.slash === 'slash' || map.slash === 'smash') map.deckung = 'deckungK'; map.slash2 = map.slash === 'slash' ? 'rueckhand' : d.clips?.slash2 || map.slash; map.slash3 = map.slash === 'slash' ? 'stab' : map.slash; map.smash2 = map.smash === 'smash' ? 'schraeg' : map.smash; if (d.ride || d.clips?.fall) for (const a of ANIMS) if (a.startsWith('fall')) map[a] = map.fall; const tools = d.noTools ? NONE : { ...TOOLS, ...(d.armed || TROOPS[id] ? { aim: null, shoot: null, xload: null, xshoot: null, throw: null, slash: null, stab: null, smash: null, block: null } : null), ...d.tools };
      if (SCHLAG[id]) Object.assign(map, SCHLAG[id]); // Hiebe ohne Schule: figures/kampf-schlag.js
      if (id === 'swordsman' || id === 'spearman') map.idle = CLIPS[map.idle].waiting;
      if (fuss && CLIPS[map.flucht]?.flightVariants) map.flucht = CLIPS[map.flucht].flightVariants;
      if (fuss) marschiert(CLIPS, id, map, M); // jeder geht in seiner Haltung (figures/soldat-marsch.js)
      ANIMS.forEach((a, i) => {
        const q = [].concat(map[a]), lie = a.startsWith('fall') || a === 'dead' || a === 'sleep' ? 1 : 0, fast = (a === 'run' || a === 'gallop') && !UNITS[id] ? 1.45 : 1; // Truppen laufen mit ihrem Marschtempo aus units.js
        const T = tools[a.replace(/\d$/, '')] ?? (a.startsWith('flinch') ? tools.flinch : undefined); /* auch bei Treffern von der Seite */ A[i] = entry(human(q[0]), T, lie, fast); if (q.length > 1) A[i].alt = [A[i], ...q.slice(1).map(x => entry(human(x), T, lie, fast))];
        // Je nach Werkzeug braucht derselbe Arbeitsschritt eine andere Haltung.
        if (d.handgriffe?.[a]) A[i].mit = Object.fromEntries(Object.entries(d.handgriffe[a]).map(([werkzeug, clip]) => [werkzeug, entry(human(clip), T, lie, fast)]));
        if (a === 'xload' && A[i].alt) A[i].alt.forEach((variant, j) => {
          const settle = CLIPS[q[j]].settle;
          if (settle) variant.settle = human(settle);
        });
      }); for (const a of MEHR) A.push(BAUGANG[a] || BAUZEUG[a] || a.startsWith('bw') || BAUWERK.includes(a) ? entry(human(BAUGANG[a] || a), BAUZEUG[a], a.startsWith('sturz') ? 1 : 0) : RAST.includes(a) ? entry(human(rastClip(a, id, map.idle)), RAST_DING[a], 0) : entry(human(a), null, a.startsWith('sturz') ? 1 : 0));

      if (id === 'spearman') {
        const idle = A[ANIM.idle].alt, guard = A[ANIM.guard];
        const rows = clips => new Set(clips.flatMap(c => c.spiel ? c.spiel.flatMap(P => [...P.row].flatMap((r, k) => Array.from({ length: P.n[k] }, (_, i) => r + i))) : Array.from({ length: c.n }, (_, i) => c.row + i)));
        guard.spearFrom = rows(idle);
        const ready = rows([guard]);
        for (const variant of idle) variant.spearFrom = ready;
      }
      for (const m of ['S', 'B', 'F', 'H', 'Y', 'A']) { C[m] = new Array(ANIMS.length).fill(null); for (const a in WALKERS) C[m][ANIM[a]] = entry(human(mitLast(a, m)), null, 0); } C.G = new Array(ANIMS.length).fill(null); for (const [a, c] of [['idle', 'holdG'], ['walk', 'carryG'], ['run', 'hasteG']]) C.G[ANIM[a]] = entry(human(c), null, 0); for (const m of ['ST', 'FT', 'FM', 'FL', 'HT', 'HL', 'BK', 'FK', 'HK', 'AK']) { C[m] = C[m[0]].slice(); for (const a of ['heb', 'setz']) C[m][ANIM[a]] = entry(human(a + m), null, 0); } // T: am Tisch, Bock, Stapel oder Haken. M: niedriger Tisch. L: Esse, Kesselrand. K: Die Last bleibt bei ihm, nur ihr Inhalt wechselt
    }
    if (d.beast) { for (const a of [...GEFECHT, 'hinken', 'torkeln']) A[ANIM[a]] = A[ANIM.walk]; A[ANIM.flucht] = A[ANIM.gallop]; } if (A[ANIM.rueck].row === A[ANIM.walk].row) A[ANIM.rueck] = { ...A[ANIM.walk], rev: 1 };
    // Kampfstile: S[1], S[2] = Bewegungstafel der ersten und zweiten Schule; was ein Stil nicht aendert, kommt aus A
    const S = [A]; for (const y of STILE[id] || []) { const z = { ...y }; if (z.flinch) richten(z, d.ride); if (z.guard && !d.ride) reihe(z); if (z.slash) z.slash2 = z.slash3 = z.slash; if (z.smash) z.smash2 = z.smash; S.push(A.map((e, i) => (z[ANIMS[i]] ? entry(human(z[ANIMS[i]]), z.props?.[ANIMS[i]] || (ANIMS[i].startsWith('flinch') && z.props?.flinch) || z.props?.alle, e.slope) : e))); }
    S.forEach((T, i) => { const L = LAGEN[(i ? STILE[id][i - 1] : FECHT[id])?.guard]; if (L) for (const a of ['guard', 'block']) if (a === 'guard' || id === 'spearman') T[ANIM[a]].lage = L.map(x => x && Object.assign(entry(human(x)), { spearFrom: T[ANIM.guard].spearFrom })); if (LAGEN.bang[id] && !i) T[ANIM.rueck].lage = [null, null, entry(human(weichtBang(CLIPS, FECHT[id].guard + 'rueck', id, M)))]; });
    const G = new Float32Array(NB * 3); (d.joints || J).forEach((j, i) => { if (j && i < NB) G.set(j.slice(0, 3), i * 3); });
    kinds[id] = { id, def: d, A, C, S, scale: d.beast ? 1 : d.s || 1, r: d.len || 0.3, more: d.more || null, art: d.beast ? 2 : d.ride ? 1 : 0, G };
    yield;
  }
  reiterei(kinds, b, human); // Schritt, Gesten im Stand, Steigen, Sturz nach links (figures/reiterei.js)
  const ding = human('ding').row, tex = b.texture(), tafel = new Tafel(), dyn = mischTafel(tafel); return BANK = { kinds, ding, tex, tafel, dyn, rows: b.rows, mat: makeFigureMaterial(tex, dyn, null, { leute: true }), fest: makeFigureMaterial(tex, dyn, null, { leute: true, fest: true }), tiere: makeFigureMaterial(tex, dyn), tiereFest: makeFigureMaterial(tex, dyn, null, { fest: true }), matFern: makeFigureMaterial(tex, dyn, null, { leute: true, fern: true }), festFern: makeFigureMaterial(tex, dyn, null, { leute: true, fest: true, fern: true }), tiereFern: makeFigureMaterial(tex, dyn, null, { fern: true }), tiereFestFern: makeFigureMaterial(tex, dyn, null, { fest: true, fern: true }) };
}

// Dauer (s), Auftreffzeitpunkt (s, falls vorhanden) und Art jeder Bewegung einer Figur – fuer Klaenge und Funken. hits = alle Treffer einer Schleife mit mehreren Schlaegen als [Sekunde, Lautstaerke 0..1], hit ist dann der Hauptschlag
const ANIM_INFO_CACHE = new Map();
export function animInfo(kind, anim, style = 0) {
  const ai = typeof anim === 'string' ? (ANIM[anim] ?? EXTRA[anim]) : anim;
  const key = kind + '|' + ai + '|' + style;
  let r = ANIM_INFO_CACHE.get(key);
  if (r) return r;
  const k = bank().kinds[kind] || bank().kinds.peasant, e = (k.S[style] || k.A)[ai];
  r = { dur: e.dur, hit: e.hit === undefined ? null : e.hit * e.dur, hits: e.hits ? e.hits.map(h => (h.length ? [h[0] * e.dur, h[1]] : [h * e.dur, 1])) : null, loop: e.loop, gait: (e.gait || 0) * (k.scale || 1) };
  ANIM_INFO_CACHE.set(key, r);
  return r;
} // gait = Weg je Schrittzyklus in Kacheln

// Pferde, die kleiner sind als das Streitross, nach Tracht. SITZ = Hoehe der Sitzflaeche: um den fehlenden Teil sitzt der Reiter tiefer (Buegel und Zuegel des kleinen Pferdes rechnen in tools/rossbau-zeug.mjs damit)
const ROSSMASS = { prussen: 0.90, litauen: 0.90 }, SITZ = 0.798;

// Traegt das Netz nirgends ein Tiermuster (faux.w), genuegt ihm das schmalere Material (skin.js). GERAET liegt zwischen Pferd und Vieh und zaehlt zu den Leuten
const nurLeute = ({ u }) => { for (let i = 11; i < u.length; i += 12) if (u[i] && u[i] !== GERAET) return false; return true; };
// Eine Detailstufe: Netz plus Instanzpuffer, der bei Bedarf waechst. Der Schatten zeichnet dieselben Instanzen mit dem groeberen Netz
class Stufe {
  constructor(view, name, netz, still, shadowOnly = false) { // still = wirft keinen Schatten, shadowOnly = Fernschatten ohne Hauptnetz
    this.view = view; this.name = name; this.netz = netz; this.leute = nurLeute(netz); this.still = !!still; this.shadowOnly = !!shadowOnly; this.tris = netz.idx.length / 3; this.n = 0; this.prevN = -1; this.dirty = true; this.blass = false; this.cap = 0; this.d = null; this.range = { start: 0, count: 0 }; this.group = null; this.minLod = 0; this.wurf = null; this.wurfTris = 0; this.geo = shadowOnly ? null : this.bau(netz); this.grow(16);
    this.mesh = shadowOnly ? null : this.haenge(this.geo, false); this.schatten(netz);
  }
  bau(q) {
    const g = new THREE.InstancedBufferGeometry(); q.fb ||= new THREE.InterleavedBuffer(q.f, 8); q.ub ||= new THREE.InterleavedBuffer(q.u, 12); q.ix ||= new THREE.BufferAttribute(q.idx, 1); const A = (b, z, o, nn) => new THREE.InterleavedBufferAttribute(b, z, o, nn);
    g.setAttribute('position', A(q.fb, 3, 0)); g.setAttribute('normal', A(q.fb, 3, 3)); g.setAttribute('uv', A(q.fb, 2, 6)); g.setAttribute('fcol', A(q.ub, 4, 0, true)); g.setAttribute('fskin', A(q.ub, 4, 4, true)); g.setAttribute('faux', A(q.ub, 4, 8, true)); g.setIndex(q.ix); g.instanceCount = 0; return g;
  }
  haenge(g, wurf) { const m = new THREE.Mesh(g, this.leute ? this.view.mat : this.view.tiere); m.frustumCulled = false; m.castShadow = wurf; m.receiveShadow = !wurf; m.visible = false; m.matrixAutoUpdate = false; m.name = (wurf ? 'schatten:' : 'fig:') + this.name; if (wurf) m.layers.set(SCHATTEN); this.view.root.add(m); return m; }
  schatten(netz) { if (this.wurf) { if (this.wurfNetz === netz) return; this.wurf.removeFromParent(); this.wurf.geometry.dispose(); } this.wurfNetz = netz; this.wurfTris = this.still ? 0 : netz.idx.length / 3; this.wurf = this.haenge(this.bau(netz), true); this.binde(this.wurf.geometry); }
  binde(g) { for (const [n, o] of [['iA', 0], ['iB', 4], ['iC', 8], ['iD', 12]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, o)); }
  grow(cap) {
    const d = new Float32Array(cap * STRIDE); if (this.d) d.set(this.d); this.d = d; this.cap = cap; this.prevN = -1; this.dirty = true; const b = this.buf = new THREE.InstancedInterleavedBuffer(d, STRIDE, 1); b.setUsage(THREE.DynamicDrawUsage);
    b.updateRanges = [this.range]; b.clearUpdateRanges = KEEP; // immer derselbe Bereich: so entsteht beim Hochladen kein Speichermuell
    if (this.geo) this.binde(this.geo); if (this.wurf) this.binde(this.wurf.geometry);
  }
  weg() { for (const m of [this.mesh, this.wurf]) if (m) { m.removeFromParent(); m.geometry.dispose(); } }
}
// Eine Figurenart, Trachtvariante, ein Werkzeug oder eine Last. L[0..3] = Detailstufen; gleich feine Stufen teilen sich ein Netz
class Group {
  constructor(view, id, make, def, vr, art) { this.view = view; this.id = id; this.make = make; this.def = def || {}; this.vr = vr || 0; this.art = art; this.L = null; this.fertig = 0; this.tris = 0; this.verts = 0; this.hoch = 1; this.rang = null; this.schnitt = 0; }
  open() { // feinstes Netz bauen, bis die groben fertig sind, vertritt es sie
    const Q = GEBACKEN.get(this.id); if (Q) { this.netze(Q); if (Q.length < 4 && !this.view.offen.includes(this)) this.view.offen.push(this); return this; }
    if (this.def.von) { const Q = GEBACKEN.get(this.def.von); if (Q) { this.netze([rangNetz(Q[0], this.def.rang)]); if (!this.view.offen.includes(this)) this.view.offen.push(this); } return this; }
    const m = new FigMesher(this.def.joints || J, this.vr); this.make(m, this.def); const g = m.toGeometry(), a = g.attributes; this.netze([ausForm({ f: a.position.data.array, u: a.fcol.data.array, idx: g.index.array }, /ross|tier/.test(this.art) ? this.art : '')]); if (!this.view.offen.includes(this)) this.view.offen.push(this); return this;
  }
  // hoch = Hoehe fuer die Stufenwahl (Tiere sind kleiner als Menschen). Netze einsetzen: [fein] oder fertige Stufen [0, 1, 2, 3], auch aus einer gebackenen Datei
  netze(Q) {
    if (this.id === 'minstrel' || this.id === 'minstrel@volk') Q = Q.map(spielmannUmhang);
    if (this.L) for (const l of new Set(this.L)) l.weg(); const s = new Stufe(this.view, this.id, Q[0], this.def.still); s.group = this; s.minLod = 0; this.L = [s, s, s, s]; this.fertig = 0; this.schnitt = this.art === 'mensch' ? schnittVon(this.id, Q[0]) : 0; this.tris = s.tris; this.verts = Q[0].f.length / 8; this.geo = s.geo; let y = 0; for (let i = 1; i < Q[0].f.length; i += 8) if (Q[0].f[i] > y) y = Q[0].f[i]; this.hoch = this.def.beast ? Math.max(0.25, Math.min(1.2, y)) : 1;
    for (let i = 1; i < Q.length; i++) this.setze(i, Q[i]);
  }
  setze(i, netz) { // Stufe i einhaengen: lohnt sie nicht, bleibt es beim feineren Netz
    const v = this.L[i - 1]; this.fertig = i; if (netz.idx.length / 3 > v.tris * 0.8) return; const s = new Stufe(this.view, this.id + '/' + i, netz, this.def.still); s.group = this; s.minLod = i; for (let k = i; k < 4; k++) this.L[k] = s; for (let k = 0; k < i; k++) if (this.L[k] === v) { v.schatten(netz); break; }
  }
  weiter() { const i = this.fertig + 1; if (i > 3) return false; this.setze(i, grob(this.L[i - 1].netz, ZIEL[this.art][i], STUFE[i - 1])); return i < 3; }
}

const AUS_PAKET = new Set(Object.values(PAKETE).flat()); // Figuren, die ihr Netz aus assets/figuren/ bekommen

export class FigureView {
  static async vorbereiten(luft) {
    let seit = performance.now();
    while (bankSchritt()) {
      if (performance.now() - seit > 18) { await luft(); seit = performance.now(); }
    }
  }
  constructor(scene, opts = {}) {
    if (globalThis.document) stoffeLaden(); const b = bank(); this.mat = b.mat; this.matFest = b.fest; this.tiere = b.tiere; this.tiereFest = b.tiereFest; this.matFern = b.matFern; this.festFern = b.festFern; this.tiereFern = b.tiereFern; this.tiereFestFern = b.tiereFestFern; this.tex = b.tex; this.dyn = b.dyn; this.tafel = b.tafel; this.weiche = new Weiche(b.tex.image.data, b.tafel); this.takt = this.taktNeu = 0; this.steht = false; this.ding = []; this.dingAlt = []; this.glatt = []; /* true: die Last wechselt ohne Blenden (o.fest = 2), nur der Hammer darf kommen und gehen */ this.kinds = b.kinds; this.heightAt = opts.heightAt || null; this.scene = scene; this.camera = opts.camera || null; this.offen = []; this.rest = false; this.fest = opts.stufe ?? null; this.sonne = 0; this.kx = this.ky = this.kz = this.kf = 0; this.druck = 1; this.blick = new Float64Array(11); this.root = new THREE.Group(); this.root.name = 'Figuren'; this.fuss = new Fussschatten(this.root); this.fern = new Fernschatten(this); scene.add(this.root);
    this.reiter = new Reiterei(); this.groups = []; this.main = Object.create(null); this.tools = Object.create(null); this.loads = Object.create(null); this.stats = { figures: 0, instances: 0, draws: 0, tris: 0, schatten: 0, stufen: [0, 0, 0, 0] };
    const grp = (id, make, def, vr, art = !def ? 'ding' : !def.beast ? 'mensch' : id.startsWith('destrier') || id.startsWith('horse') ? 'ross' : 'tier') => { const g = new Group(this, id, make, def, vr, art); this.groups.push(g); return g; };
    for (const id in this.kinds) { const k = this.kinds[id], d = k.def, V = d.vars ? Array.from({ length: d.vars }, (_, i) => grp(id + '#' + i, d.make, d, i)) : null; this.main[id] = { k, g: V ? V[0] : grp(id, d.make, d), vars: V, more: null, tools: null, cargo: null, tracht: null, rang: null }; if (d.cargo) { const c = this.main[id].cargo = Object.create(null); for (const l in d.cargo) c[l] = grp('fracht:' + l, d.cargo[l], d, 0, 'ding'); } }
    for (const id in PROPS) this.tools[id] = grp('werkzeug:' + id, PROPS[id]); this.schlag = new Set([this.tools.hammer, this.tools.chisel]); for (const id in LOADS) { const g = grp('last:' + id, LOADS[id].make); g.arm = LOADS[id].mode === 'A' ? 1 : 0; this.loads[id] = { g, L: [g], mode: LOADS[id].mode, sync: LOADS[id] }; } for (const id in TEILE) { const g = grp('last:' + id, TEILE[id].make, { spaet: 1 }, 0, 'ding'); this.loads[id] = { g, L: [g], mode: TEILE[id].mode, sync: TEILE[id] }; } this.dinge = Object.create(null); for (const id in DINGE) this.dinge[id] = grp('ding:' + id, DINGE[id], { spaet: 1 }, 0, 'ding');
    for (const id in AUSRUESTUNG) {
      const r = this.main[id];
      if (r) r.ausruestung = grp('ausruestung:' + id, AUSRUESTUNG[id]);
    }
    // Rangabzeichen: entstehen erst, wenn jemand einen Rang hat
    const Z = {}; for (const id in ABZEICHEN) Z[id] = grp(id, ABZEICHEN[id].make, { still: ABZEICHEN[id].still, spaet: 1 }, 0, 'ding'); for (const id in RANG) if (this.main[id]) this.main[id].rang = RANG[id].map(q => Z[q]);
    // Werkzeuglisten je Bewegung vorab aufloesen, damit add() nichts nachschlagen muss
    const satz = new Map(); /* gleiche Liste, gleiche Dinge: Wechselt die Bewegung, bleibt in der Hand, was darin ist */ for (const id in this.main) { const r = this.main[id]; r.tools = r.k.S.map(A => A.map(e => { if (!e.props) return null; let L = satz.get(e.props); if (!L) satz.set(e.props, L = e.props.map(p => this.tools[p])); return L; })); if (r.k.more) r.more = r.k.more.map(m => this.main[m]); }
    // Gedaechtnis fuer weiche Uebergaenge (nur mit o.id)
    this.wer = 0; this.haupt = new Set(); // Nummern derer, die ein Faehnlein fuehren oder sein Banner tragen (verband.js)
    this.lagen = null; // Map o.id -> { x, y, z, yaw, anim (-1 = wie gemeldet), t (Sekunden seit Beginn), ph (Phase 0..1 fest, -1 = nach t) }: eigene Lage im Bild fuer Kletternde, Fallende und Gedraenge (js/render/sturm-leiter.js)
    this.raeder = new Karrenraeder(this.weiche);
    this.arbeitsposen = new Arbeitsposen(this.weiche);
    this.slot = new Map(); this.free = []; this.tick = 0; this.mem = null; this.top = 0; this.memGrow(2048); this.grp = grp; this.trachten(); ANSICHTEN.add(this);
    this.touched = []; this.prevTouched = [];
    // Je Material ein Dreieck ohne Ausdehnung steht die ersten Bilder in der Szene: So sind alle beim Laden uebersetzt, auch wenn der erste Reiter oder das erste Verblassen spaeter kommt. Danach bleiben sie versteckt liegen, sonst vergisst der Renderer das Programm
    this.vorab = [[0, 'mat'], [0, 'matFest'], [GERAET - 1, 'tiere'], [GERAET - 1, 'tiereFest'], [0, 'matFern'], [0, 'festFern'], [GERAET - 1, 'tiereFern'], [GERAET - 1, 'tiereFestFern']].map(([muster, stoff]) => { const v = new Stufe(this, 'vorab', { f: new Float32Array(24), u: new Uint8Array(36).fill(muster), idx: new Uint16Array([0, 1, 2]) }); v.geo.instanceCount = v.wurf.geometry.instanceCount = 1; v.mesh.material = this[stoff]; v.mesh.visible = v.wurf.visible = true; return v; });
  }
  // Trachten je Bauherr anmelden: r.tracht[name] = Gruppen der Varianten. Ohne Datei bleibt die Liste leer, dann gilt das alte Netz
  trachten() {
    for (const id in this.main) { const r = this.main[id], T = Object.create(null); let da = false; for (const key of GEBACKEN.keys()) { const [a, b] = key.split('@'); if (a !== id || !b) continue; const g = this.groups.find(g => g.id === key) || this.grp(key, r.k.def.make, r.k.def); if (r.rang) g.rang ||= [1, 2, 3].map(n => this.grp(`${key}/rang${n}`, null, { von: key, rang: n, still: n === 1, spaet: 1 }, 0, 'ding')); (T[b.split('#')[0]] ||= []).push(g); da = true; } r.tracht = da ? T : null; }
    // Landvolk: Berufe leihen sich passende Personen (VOLK), 'volk' gilt fuer jeden Bauherrn ohne eigene Tracht
    for (const id in VOLK) { const [von, L] = VOLK[id], V = this.main[von]?.tracht?.volk, r = this.main[id]; if (V && r && id !== von) (r.tracht ||= Object.create(null)).volk = L.map(i => V[i % V.length]); }
    // Frauen in Männerberufen und umgekehrt (trachtNach)
    for (const [name, T] of [['frau', FRAU], ['mann', MANN]]) for (const id in T) { const [von, L] = T[id], V = this.main[von]?.tracht?.volk, r = this.main[id]; if (V && r) (r.tracht ||= Object.create(null))[name] = L.map(i => V[i % V.length]); }
  }
  // Zufallswert fuer den Instanzpuffer, davor die Nummer der Partei: Truppen aus alten Netzen bekommen das Tuch ihrer Partei (PARTEITUCH in farben.js). Gebackene bringen ihr Tuch mit, umgefaerbt bekaemen sie Flecken
  farbe(kind, r, tracht, seed) { return tracht === undefined || TROOPS[kind] === undefined || r.tracht !== null && (r.tracht[tracht] || r.tracht.volk) ? Math.min(seed, 0.999) : parteiNr(tracht, !!r.k.def.ride) + Math.min(seed, 0.999); }
  // Netz einer Figur: Tracht des Bauherrn, sonst Variante, sonst das eine Netz
  netz(r, tracht, seed, fassung) { if (r.k.def.wahl) return r.vars[fassung || 0]; const V = (r.tracht !== null && ((tracht !== undefined && r.tracht[tracht]) || r.tracht.volk)) || r.vars; return V === null ? r.g : V[(seed * 13.37 % 1 * V.length) | 0]; }
  memGrow(n) { const o = this.mem, g = (T, k) => { const a = new T(n); if (o) a.set(o[k]); return a; }; this.mem = { x: g(Float32Array, 'x'), z: g(Float32Array, 'z'), way: g(Float64Array, 'way'), clip: g(Int32Array, 'clip'), t: g(Float64Array, 't'), yaw: g(Float32Array, 'yaw'), gang: g(Uint8Array, 'gang'), dt: g(Float32Array, 'dt'), weg: g(Float32Array, 'weg'), row: g(Int32Array, 'row'), lod: g(Int8Array, 'lod'), alt: g(Int8Array, 'alt'), ab: g(Float64Array, 'ab'), seen: g(Int32Array, 'seen'), neu: g(Uint8Array, 'neu'), ein: g(Float64Array, 'ein'), seg: g(Uint8Array, 'seg'), kl: g(Float32Array, 'kl'), kv: g(Float32Array, 'kv'), kw: g(Float32Array, 'kw'), um: g(Int8Array, 'um'), sl: g(Float32Array, 'sl'), sv: g(Float32Array, 'sv'), ul: g(Float32Array, 'ul'), uv: g(Float32Array, 'uv'), sr: g(Float32Array, 'sr'), hx: g(Float32Array, 'hx'), hz: g(Float32Array, 'hz'), hyaw: g(Float32Array, 'hyaw'), hdy: g(Float32Array, 'hdy'), hl: g(Float32Array, 'hl'), hsf: g(Float32Array, 'hsf'), hsl: g(Float32Array, 'hsl'), n }; }
  // Ein Schlag trifft Figur id: li, vo = Richtung und Staerke (0..1) gegen ihren Blick, nach links und nach vorn. Der Rumpf schwingt aus wie eine gedaempfte Feder, der Ausschlag ist nach 1/STOSS_W Sekunden am groessten
  // Folgen Treffer dicht aufeinander, nimmt der Rumpf vom neuen nur so viel an, dass er sich nie weiter als STOSS_MAX (Bogenmass) neigt: Sonst klappte er bei drei Hieben in einer halben Sekunde nach hinten um. sr = was nach einem Wechsel der Bewegung noch in der gezeigten Haltung steckt
  stoss(id, li, vo) {
    const s = this.slot.get(id), q = this.mem; if (s === undefined) return; const l = q.sl[s], v = q.sv[s], a = q.ul[s], b = q.uv[s], M = STOSS_MAX - q.sr[s]; li *= STOSS_V; vo *= STOSS_V;
    let k = 1; if (gipfel(l, v, a + li, b + vo) > M) { let o = 1; k = 0; for (let i = 0; i < 10; i++) { const m = (k + o) / 2; if (gipfel(l, v, a + m * li, b + m * vo) > M) o = m; else k = m; } } q.ul[s] = a + k * li; q.uv[s] = b + k * vo;
  }
  federe(s, dt, neu) {
    const q = this.mem, W = this.weiche; let l = q.sl[s], v = q.sv[s], a = q.ul[s], b = q.uv[s]; if (l === 0 && v === 0 && a === 0 && b === 0 && q.sr[s] === 0) { W.stossL = W.stossV = 0; return; } q.sr[s] = q.sr[s] < 0.004 ? 0 : q.sr[s] * Math.exp(-dt / 0.2);
    if (neu) { /* der Ausschlag steckt schon in der gezeigten Haltung und klingt mit ihr aus */ q.sr[s] = Math.min(STOSS_MAX, q.sr[s] + Math.sqrt(l * l + v * v)); l = v = 0; const g = gipfel(0, 0, a, b), M = STOSS_MAX - q.sr[s]; if (g > M) { a *= M / g; b *= M / g; } }
    const E = Math.exp(-STOSS_W * dt); let j = (a + STOSS_W * l) * dt; l = (l + j) * E; a = (a - STOSS_W * j) * E; j = (b + STOSS_W * v) * dt; v = (v + j) * E; b = (b - STOSS_W * j) * E;
    if (Math.abs(l) + Math.abs(v) < 0.004 && Math.abs(a) + Math.abs(b) < 0.08) l = v = a = b = 0; q.sl[s] = l; q.sv[s] = v; q.ul[s] = a; q.uv[s] = b; W.stossL = l; W.stossV = v;
  }
  // Schritt in die Richtung, in die der Koerper wirklich geht. Rueckwaerts und seitwaerts gibt es nur gerade, gewichen wird aber schraeg, und wer noch weicht, waehrend es schon wieder vorangeht, schoebe die Fuesse gegen den Weg.
  // Rueckgabe: um so viel laeuft der Schritt weiter (negativ: dieselbe Bewegung zurueck). weiche.schraeg = um diesen Winkel neben ihrer eigenen Richtung setzt die Figur die Fuesse (uebergang.js, beine)
  schreite(s, e, dx, dz, d, yaw, dt, neu) {
    const q = this.mem, si = Math.sin(yaw), co = Math.cos(yaw), li = dx * co - dz * si, vo = dx * si + dz * co, wl = e.weg === null ? 0 : e.weg[0], wv = e.weg === null ? 1 : e.weg[1], k = neu ? 1 : 1 - Math.exp(-dt / 0.07), v = dt > 0 ? 1 / dt : 0;
    if (d > 1e-5 && v > 0) { q.kl[s] += (li * v - q.kl[s]) * k; q.kv[s] += (vo * v - q.kv[s]) * k; } const l = Math.sqrt(q.kl[s] ** 2 + q.kv[s] ** 2), an = q.kl[s] * wl + q.kv[s] * wv; if (e.weg === null) q.um[s] = 1; else if (neu || q.um[s] === 0 || Math.abs(an) > 0.3 * l) q.um[s] = an < 0 ? -1 : 1;
    if (l < 0.05) { this.weiche.schraeg = q.kw[s]; return q.um[s] * d; } const u = q.um[s], lim = e.weg === null ? 0.5 : 1.35; let w = Math.atan2(u * (q.kl[s] * wv - q.kv[s] * wl), u * an); const a = Math.abs(w); w = Math.max(-lim, Math.min(lim, w)) * Math.min(1, Math.max(0, (a - 0.05) / 0.12));
    if (!neu) w = q.kw[s] + Math.max(-7 * dt, Math.min(7 * dt, w - q.kw[s])); q.kw[s] = w; this.weiche.schraeg = w; /* springt nie: der schwingende Fuss haengt an seiner Bahn */ const c = Math.cos(w), n = Math.sin(w); return li * (wl * c + wv * n) + vo * (wv * c - wl * n);
  }
  // Geometrien vorab bauen (Ladebildschirm). Ohne Liste: alle feinen Netze, die groben folgen in Bildpausen. Mit Liste: nur diese, samt allen Stufen. rest = true: was fehlt und zu sehen sein kann (lohnt), entsteht danach in Bildpausen
  warm(list, rest = false) { this.rest = rest; for (const g of this.groups) if (!g.L && !g.def.spaet && (!list || list.some(k => g.id.split(/[#@]/)[0] === k || g.id.endsWith(':' + k)))) g.open(); if (list) this.grobes(1e9); return this; }
  // Lohnt ein Netz auf Vorrat? Ein altes Menschennetz kostet mit seinen groben Stufen bis zu 50 ms, und fast keines davon ist je zu sehen: Wer eine Tracht „volk“ hat, traegt immer sie (netz()),
  // und wer in einem Paket steht, bekommt sein gebackenes Netz mit der Datei, sobald ihn ein Bauwerk oder eine Truppe braucht (trachtwahl.js). Fehlt die Datei, baut put() das alte Netz beim ersten Auftritt
  lohnt(g) { if (GEBACKEN.has(g.id)) return true; const id = g.id.split(/[#@]/)[0], r = this.main[id]; return !r || !(r.tracht?.volk || AUS_PAKET.has(id)); }
  // grobe Stufen nachrechnen, hoechstens ms Millisekunden lang
  grobes(ms) {
    const t = performance.now(); while (this.offen.length) { if (!this.offen[0].weiter()) this.offen.shift(); if (performance.now() - t > ms) return; }
    if (this.rest && ms < 100) { const g = this.groups.find(g => !g.L && !g.def.spaet && this.lohnt(g)); if (g) g.open(); else this.rest = false; }
  }

  begin() {
    this.arbeitsposen.frei();
    this.fuss.n = 0;
    const prev = this.prevTouched; for (let i = 0; i < prev.length; i++) { const g = prev[i]; g.n = 0; g.blass = false; g.dirty = false; } this.tick++; this.takt = Math.min(0.25, this.taktNeu); this.taktNeu = 0; this.jetzt = performance.now() / 1000; if (this.tick === 30) for (const v of this.vorab) v.mesh.visible = v.wurf.visible = false; const S = this.stats; S.figures = 0; S.stufen.fill(0); if (this.offen.length || this.rest) this.grobes(1.5);
    const e = this.scene.userData.engine, c = this.camera || e?.camera; if (this.sonne < 90) this.sonne = this.licht() ? 1e9 : this.sonne + 1;
    if (c) { c.updateMatrixWorld(); const m = c.matrixWorld.elements; this.kx = m[12]; this.ky = m[13]; this.kz = m[14]; this.kf = (e?.h || globalThis.innerHeight || 900) * (e?.base || globalThis.devicePixelRatio || 1) / (2 * Math.tan(c.fov * Math.PI / 360)); const B = this.blick, t = Math.tan(c.fov * Math.PI / 360); for (let i = 0; i < 9; i++) B[i] = m[i + (i / 3 | 0)]; B[9] = t * c.aspect; B[10] = t; } else this.kf = 0;
  }
  // Schattenkamera der Sonne sieht zusaetzlich die groben Schattennetze
  licht() { let o = this.scene, da = false; while (o.parent) o = o.parent; o.traverse?.(l => { if (l.isDirectionalLight && l.castShadow) { l.shadow.camera.layers.enable(SCHATTEN); da = true; } }); return da; }
  // Steht die Stelle (dx, dy, dz von der Kamera aus) samt Rand ausserhalb des Bildes?
  abseits(dx, dy, dz) { const B = this.blick, v = -(dx * B[6] + dy * B[7] + dz * B[8]); return v < -RAND || Math.abs(dx * B[0] + dy * B[1] + dz * B[2]) > Math.max(0, v) * B[9] + RAND || Math.abs(dx * B[3] + dy * B[4] + dz * B[5]) > Math.max(0, v) * B[10] + RAND; }
  // Eine Figur wechselt die Nummer und bleibt dieselbe: Haltung, Fuesse und Detailstufe gehen mit (auf dem Ebenhoch tauschen der Mann und sein Abbild die Plaetze)
  uebergib(von, an) { const s = this.slot.get(von), alt = this.slot.get(an); if (s === undefined) return; if (alt !== undefined) { this.weiche.los(alt * 2); this.weiche.los(alt * 2 + 1); this.free.push(alt); } this.slot.delete(von); this.slot.set(an, s); }
  // Detailstufe nach Bildhoehe h; war = bisherige Stufe (-1 = keine), Wechsel erst mit etwas Spielraum
  stufe(h, war) { let i = h >= STUFE[0] ? 0 : h >= STUFE[1] ? 1 : h >= STUFE[2] ? 2 : 3; if (war >= 0 && i !== war) { const g = STUFE[i > war ? war : i]; if (Math.abs(h - g) < g * SPIEL && Math.abs(i - war) === 1) i = war; } return i; }

  add(kind, x, y, z, yaw, anim, t, o) {
    o = o || NONE; let ph = -1; if (this.lagen !== null && o.id !== undefined && !o.frei) { const q = this.lagen.get(o.id); if (q !== undefined) { x = q.x; y = q.y; z = q.z; yaw = q.yaw; if (q.anim >= 0) { anim = q.anim; t = q.t; ph = q.ph; } } }
    const angel = o.angel && o.id === o.angel.id ? o.angel : null;
    const jagd = kind === 'hunter' && o.jagd?.id === o.id ? o.jagd : null;
    if (angel?.t != null) kind = 'fisher';
    if (kind === 'jester' && anim === ANIM.juggle && o.verbeugt != null && ph < 0) { anim = ANIM.verneigen; ph = o.verbeugt; }
    const r = this.main[kind] || this.main.peasant, k = r.k; o = o || NONE; const seed = o.seed === undefined ? 0.37 : o.seed, cart = r.cargo !== null, load = o.carry && !cart ? this.loads[o.carry] : undefined;
    const sty = o.style !== undefined && k.S.length > o.style ? o.style : 0; let e = k.S[sty][anim] || k.A[0], held = false; const greift = anim === ANIM.heb || anim === ANIM.setz, art = l => (greift && (o.bleibt && k.C[l.mode + 'K'] || o.tief > 0.25 && hoehe(k.C, l.mode, o.tief)) || k.C[l.mode]); if (greift && o.lang) t *= GRIFF / o.lang; // schwere Lasten brauchen laenger

    if (load === undefined && o.gruss && k.C.G !== undefined && k.C.G[anim] !== null) e = k.C.G[anim]; // gruesst mit der freien Hand
    else if (load !== undefined && k.C[load.mode] !== undefined) { const c = art(load)[anim]; if (c) { e = c; held = true; } } else if (o.trage && this.loads[o.trage] && k.C.S !== undefined) e = art(this.loads[o.trage])[anim] || e; // Griff mit noch oder schon leerer Hand: dieselbe Fassung, damit beim Wechsel nichts springt
    if (e.mit && o.wz) {
      e = e.mit[o.wz[1] || o.wz[0]] || e;
      if (o.hofzeit != null) t = o.hofzeit * e.dur;
    }
    if (o.lage > 0 && e.lage !== null) e = e.lage[o.lage] || e; // hinteres Glied, wankender Haufen (js/render/verband.js)
    if (e.alt !== null) {
      // Decouple the flight posture from body size and initial stride phase.
      const choice = anim === ANIM.flucht ? wirr(seed, 1) : seed;
      e = e.alt[choice > 0 ? Math.ceil(choice * e.alt.length) - 1 : 0];
    }
    if (r.more !== null) e = this.reiter.waehle(this, k.S[sty], e, anim, t, o.id, x, z, (o.scale === undefined ? 1 : o.scale) * k.scale, seed);
    const ross = r.more !== null ? (o.tracht !== undefined && ROSSMASS[o.tracht] || 1) * (k.def.horseScale || 1) * wuchs(seed) : 1;
    // Einzelbilder bestimmen. Mit o.id zaehlt der Weg den Schritt, und Uebergaenge laufen weich (figures/uebergang.js)
    let a, b, m, u, s = -1, neu = false, frisch = false, kehrt = false, dt = 0; const W = this.weiche, tempo = e.streu > 0 && !e.sync ? 1 + e.streu * (2 * wirr(seed, 0) - 1) : 1; W.schraeg = 0;
    if (o.id !== undefined) {
      s = this.slot.get(o.id); if (s === undefined) { s = this.free.length ? this.free.pop() : this.top++; if (s >= this.mem.n) this.memGrow(this.mem.n * 2); this.slot.set(o.id, s); this.mem.seen[s] = -9; }
      const q = this.mem, dx = x - q.x[s], dz = z - q.z[s], d = Math.sqrt(dx * dx + dz * dz), tl = q.t[s];
      if (q.seen[s] < this.tick - 1) { frisch = true; q.neu[s] = 1; q.way[s] = seed * 7.31; q.sl[s] = q.sv[s] = q.ul[s] = q.uv[s] = q.sr[s] = q.kl[s] = q.kv[s] = q.kw[s] = q.um[s] = 0; q.hl[s] = -1; this.ding[s] = null; q.dt[s] = 9; }
      else {
        neu = q.clip[s] !== e.row || e.gait === 0 && t < tl - 0.1; /* langsam rueckwaerts gespielt (Aufstehen) ist kein Neubeginn */ kehrt = neu && (this.steht || e.slope === 1 && Math.abs(winkel(yaw - q.yaw[s])) > 2); /* steht = die Uhr steht (Zeitleiste auf dem Fechtboden): zeigen, was eingestellt ist */ /* derselbe Koerper am Boden, nur andersherum beschrieben: nichts zu ueberblenden */ if (!neu && t > tl) { dt = Math.min(0.25, t - tl); if (dt > this.taktNeu) this.taktNeu = dt; } else dt = this.takt; // dt in Spielsekunden, bei Pause null
        if (e.gait > 0 && d < 1.5) { if (neu && q.gang[s] === 0 && k.art === 0) q.way[s] = Math.floor(q.way[s]) + W.anschluss(s * 2, e, seed * 13); const vor = k.art === 0 && e.rev !== 1 ? this.schreite(s, e, dx, dz, d, yaw, dt, neu) : e.rev === 1 || SEIT[anim] === 0 && d > 1e-5 && dx * Math.sin(yaw) + dz * Math.cos(yaw) < -0.5 * d ? -d : d; q.way[s] += (vor + (k.art === 2 ? 0.3 * Math.abs(winkel(yaw - q.yaw[s])) : 0)) / (e.gait * k.scale * ross * (o.scale === undefined ? 1 : o.scale) * (o.schritt || 1)); } // Tiere treten beim Wenden. Der Schritt ist so lang wie die Figur gross
      }
      q.x[s] = x; q.z[s] = z; q.yaw[s] = yaw; q.t[s] = t; q.clip[s] = e.row; q.gang[s] = e.gait > 0 ? 1 : 0; q.seen[s] = this.tick; u = e.gait > 0 ? q.way[s] : e.loop ? t * e.rate * tempo + (e.sync ? 0 : seed * 7.31) : t * e.rate * tempo;
    } else u = e.loop ? t * e.rate * tempo + (e.sync ? 0 : seed * 7.31) : t * e.rate * tempo; if (o.rueck && e.loop && !e.gait) u = -u; // Kurbel rueckwaerts
    if (anim === ANIM.juggle && kind === 'jester' && o.wurfzeit != null && ph < 0) ph = o.wurfzeit;
    if (e.spiel !== null && ph < 0) { // Spielplan: Die Fassung haengt an der Figur, der Einstieg auch daran, wie weit sie schon gegangen ist. Wer zum zweiten Mal stehen bleibt, beginnt woanders
      const P = e.spiel[(wirr(seed, 1) * e.spiel.length) | 0], q = this.mem; let ein, i = 0; if (s >= 0) { if (neu || frisch) { const w = (q.way[s] * 64) | 0, j = (wirr(seed, 2 + w * 2) * (P.ab.length >> 1)) << 1; q.ein[s] = P.ab[j] + P.ab[j + 1] * wirr(seed, 3 + w * 2); q.seg[s] = 0; } ein = q.ein[s]; i = q.seg[s]; } else { const j = (wirr(seed, 2) * (P.ab.length >> 1)) << 1; ein = P.ab[j] + P.ab[j + 1] * wirr(seed, 3); }
      const T = P.t0; let v = (t * tempo + ein) % P.dur; if (!(v >= 0)) v = 0; if (i >= P.len) i = 0; while (v < T[i]) i--; while (v >= T[i + 1]) i++; if (s >= 0) q.seg[s] = i;
      const n = P.n[i]; u = (v - T[i]) / (T[i + 1] - T[i]); if (P.takt[i] !== null) u = imTakt(P.takt[i], u); u *= n - 1; a = u | 0; if (a > n - 2) a = n - 2; m = u - a; b = a + 1; a += P.row[i]; b += P.row[i];
    } else if (e.settle && ph < 0 && t > e.dur) {
      // Keep the reload clock and transition identity through the wait for the next shot.
      const hold = e.settle, last = hold.n - 1;
      const frame = Math.min(1, (t - e.dur) / hold.dur) * last;
      a = Math.floor(frame); m = frame - a; b = hold.row + Math.min(last, a + 1); a += hold.row;
    } else {
      if (ph >= 0) u = ph; const n = e.n, K = e.takt; if (e.loop) { const z = Math.floor(u); u -= z; if (e.eigen > 0) u = eigenheit(e, u, seed, z); if (K !== null) u = imTakt(K, u); u *= n; a = u | 0; if (a >= n) a = 0; m = u - a; b = a + 1; if (b >= n) b = 0; } else if (u >= 1) { a = b = n - 1; m = 0; } else { u = u > 0 ? (K !== null ? imTakt(K, u) : u) * (n - 1) : 0; a = u | 0; m = u - a; b = a + 1; }
      a += e.row; b += e.row;
    }
    let geste = 0; if (e.gesten) { const n = Math.floor(e.loop ? t * e.rate * tempo + seed * 7.31 : 0), d = this.reiter.geste(e, seed, n, false); geste = this.reiter.geste(e, seed, n, true); a += d; b += d; geste -= d; }
    const size = (o.scale === undefined ? 1 : o.scale) * k.scale, ga = a, gb = b, gm = m; let px = 1e9; if (this.kf > 0) { const dx = x - this.kx, dy = y + size * 0.5 - this.ky, dz = z - this.kz; px = size * this.kf / Math.sqrt(dx * dx + dy * dy + dz * dz); }
    W.px = px;
    // A paused zoom must not discard an in-flight pose. Reuse its uploaded row
    // without starting a blend or computing any new distant poses.
    const frozen = this.steht && !frisch && !neu && dt === 0 && px < FERN ? W.T : null;
    if (s >= 0) { this.federe(s, dt, neu); this.mem.row[s] = m > 0.5 ? b : a; /* fuer Fackeln in der Hand (sturm-feuer.js) */
      if (frozen && frozen[s * 2]) { a = b = DYN + frozen[s * 2].platz; m = 0; }
      else if (frisch || kehrt || px < FERN) { W.los(s * 2); W.merke(s * 2, a, b, m, x, y, z, yaw, size); } else { const r = W.zug(s * 2, k.art, k.G, e, neu, UEBER[anim] ?? UEBER[0], a, b, m, x, y, z, yaw, size, dt, o.rx || 0, o.rz || 0, o.ry || 0, o.schwung || 0, o.gaze ? (px >= 40 ? o.gaze : null) : px >= 100 ? o.opponent : null, kind === 'minstrel' ? k.A[ANIM.lute] : null, o.nick || 0); if (r >= 0) { a = b = r; m = 0; } } }
    // Hangneigung
    let sf = 0, sl = 0; const H = this.heightAt;
    if (H !== null && e.slope !== 0) {
      const hy = o.boden !== undefined ? o.boden : H(x, z);
      if (Math.abs(hy - y) < 0.2) {
        const q = s >= 0 ? this.mem : null, l = k.r;
        if (q !== null && q.hl[s] === l && q.hx[s] === x && q.hz[s] === z && q.hyaw[s] === yaw && q.hdy[s] === hy) { sf = q.hsf[s]; sl = q.hsl[s]; }
        else {
          const c = Math.cos(yaw), i = Math.sin(yaw);
          sf = (H(x + i * l, z + c * l) - H(x - i * l, z - c * l)) / (2 * l);
          sl = (H(x + c * l * 0.5, z - i * l * 0.5) - H(x - c * l * 0.5, z + i * l * 0.5)) / l;
          if (q !== null) { q.hl[s] = l; q.hx[s] = x; q.hz[s] = z; q.hyaw[s] = yaw; q.hdy[s] = hy; q.hsf[s] = sf; q.hsl[s] = sl; }
        }
      }
    }
    const zufall = this.farbe(kind, r, o.tracht, seed), team = o.team || WHITE, vis = o.fade === undefined ? 1 : 1 - o.fade; if (vis <= 0.004) return; this.stats.figures++; this.wer = k.art === 0 && TROOPS[kind] !== undefined ? (this.haupt.has(o.id) ? FUSSMANN + HAUPT : FUSSMANN) : 0; // Soldat zu Fuss, Fuehrer (figures/fernbild.js)
    // Detailstufe: Bildhoehe der Figur, mit o.id samt Ueberblenden
    let lod = 0, alt = -1, w = 0; if (this.fest !== null) lod = this.fest; else if (this.kf > 0) {
      let h = px * r.g.hoch / this.druck; if (h >= STUFE[1] && this.abseits(x - this.kx, y + size * 0.5 - this.ky, z - this.kz)) h = STUFE[1] * 0.9;
      if (s < 0) lod = this.stufe(h, -1); else { const q = this.mem; if (q.neu[s]) { q.neu[s] = 0; q.lod[s] = lod = this.stufe(h, -1); q.alt[s] = -1; } else { lod = this.stufe(h, q.lod[s]); if (lod !== q.lod[s]) { q.alt[s] = q.lod[s]; q.lod[s] = lod; q.ab[s] = this.jetzt; } if (q.alt[s] >= 0) { w = (this.jetzt - q.ab[s]) / WECHSEL; if (w >= 1 || w < 0) { q.alt[s] = -1; w = 0; } else { alt = q.alt[s]; w = Math.max(0.01, w); } } } }
    }
    this.lod = lod; this.alt = alt; this.w = w; this.stats.stufen[lod]++;
    let ry = y; if (ross !== 1) { const w = e.loop ? 1 : anim === ANIM.dead ? 0 : e.slope === 1 ? 1 - Math.min(1, t * e.rate / 0.75) : 1; ry -= (1 - ross) * SITZ * size * w * w * (3 - 2 * w); } // im Sturz kommt der Reiter auf dem Boden an
    const base = this.netz(r, o.tracht, seed, o.fassung), G = o.outfit?.(this, base, o.id) || base;
    const pose = G.pose;
    if (e.slope === 0 && (H === null || Math.abs(H(x, z) - y) < 0.2)) this.fuss.lege(x, y, z, yaw, (k.art === 0 ? 0.24 : k.art === 1 ? 0.34 : k.r) * size, (k.art === 0 ? 0.24 : k.art === 1 ? 0.78 : k.r * 1.6) * size, vis); // Kontaktschatten
    if (cart && s >= 0) {
      const row = this.raeder.bild(s, this.tick, x, z, yaw, size, sf, a, b, m);
      if (row >= 0) { a = b = row; m = 0; }
    }
    const handel = o.handel && o.handel.id === o.id ? o.handel : null;
    if (jagd || handel) {
      const row = this.arbeitsposen.bild(a, b, m, P => (jagd ? wildInHand : handelsgriff)(P, jagd || handel, x, ry, z, yaw, size));
      if (row >= 0) { a = b = row; m = 0; }
    } else if (angel || o.wurfende && o.id === o.wurfende.id) {
      const row = this.arbeitsposen.bild(a, b, m, P => angel ? angelbild(angel, size, ry, P, CLIPS) : auffangen(P, o.wurfende));
      if (row >= 0) { a = b = row; m = 0; }
    }
    this.put(G, x, ry, z, yaw, pose ?? a, pose ?? b, pose == null ? m : 0, size, team, zufall, vis, sf, sl);
    if (G.prop && pose != null) this.put(this.tools[G.prop], x, ry, z, yaw, pose, pose, 0, size, team, zufall, vis, sf, sl);
    if (r.ausruestung && o.tracht === 'frau' && r.tracht?.frau && G === base)
      this.put(r.ausruestung, x, ry, z, yaw, a, b, m, size, team, seed, vis, sf, sl);
    if (o.belt) this.put(o.belt, x, ry, z, yaw, a, b, m, size, team, seed, vis, sf, sl);
    if (r.more !== null && !o.allein) for (let i = 0; i < r.more.length; i++) { // Reiter auf Ross: gleiches Einzelbild, andere Zeilen
      const q = r.more[i], E = e.pferd || q.k.A[e.ross >= 0 ? e.ross : anim] || q.k.A[0], up = E.row - e.row + geste; let c = ga + up, d = gb + up, w = gm; if (s >= 0 && i === 0) {
        if (frozen && frozen[s * 2 + 1]) { c = d = DYN + frozen[s * 2 + 1].platz; w = 0; }
        else if (frisch || px < FERN) { W.los(s * 2 + 1); W.merke(s * 2 + 1, c, d, w, x, y, z, yaw, size * ross); } else { const r = W.zug(s * 2 + 1, q.k.art, q.k.G, E, neu, UEBER[anim] ?? UEBER[0], c, d, w, x, y, z, yaw, size * ross, dt, 0, 0, 0, 0); if (r >= 0) { c = d = r; w = 0; } } }
      const hMesh = k.def.horseVar !== undefined && q.tracht?.[o.tracht]?.[k.def.horseVar]
        ? q.tracht[o.tracht][k.def.horseVar]
        : k.def.horseVar !== undefined && !(o.tracht !== undefined && q.tracht?.[o.tracht]) && q.vars?.[k.def.horseVar]
          ? q.vars[k.def.horseVar]
          : this.netz(q, o.tracht, seed * 29.3 % 1);
      this.put(hMesh, x, y, z, yaw, c, d, w, size * ross, team, this.reiter.wert(zufall < 1 ? zufall : zufall + 8, s), vis, sf, sl);
    }
    const R = o.rank > 0 ? G.rang || r.rang : null; if (R !== null) this.put(R[o.rank > 3 ? 2 : o.rank - 1], x, ry, z, yaw, a, b, m, size, team, seed, vis, sf, sl);
    if (cart) { if (o.carry) this.put(r.cargo[o.carry] || r.cargo['*'], x, y, z, yaw, a, b, m, size, team, seed, vis, sf, sl); return; }
    // Werkzeug und Last: Neues erscheint, waehrend die Hand danach greift, Abgelegtes verblasst in der Hand
    const wild = jagd?.last && jagd.ort;
    if (wild) zeigeWild(this, jagd.u, ...wild, vis);
    const T = wild ? OHNE : held ? load.L : o.wz ? this.werkzeug(o.wz) : r.tools[sty][anim] || OHNE; let war = OHNE, da = 1, noch = 0;
    if (s >= 0) { const q = this.mem, j = this.ding[s]; if (!j) { this.ding[s] = T; this.dingAlt[s] = OHNE; this.glatt[s] = false; q.dt[s] = 9; } else { if (j !== T) { const fest = o.fest && (!greift || held || o.trage && j === this.loads[o.trage]?.L); this.glatt[s] = o.fest === 2; if (fest) { let alt = OHNE; if (o.fest === 2) for (let i = 0; i < j.length; i++) if (this.schlag.has(j[i])) { if (alt === OHNE) alt = [j[i]]; else alt.push(j[i]); } this.dingAlt[s] = alt; } else if (j.length) { this.dingAlt[s] = j; q.weg[s] = 0; } this.ding[s] = T; if (o.fest === 2) q.weg[s] = 0; let armJ = false, armT = false; for (let i = 0; i < j.length; i++) if (j[i].arm === 1) { armJ = true; break; } if (armJ) for (let i = 0; i < T.length; i++) if (T[i].arm === 1) { armT = true; break; } q.dt[s] = fest && o.fest !== 2 || armJ && armT /* der Handkorb bleibt am Arm, er füllt oder leert sich nur */ ? 9 : 0; /* fest: Was er aufhebt oder hinstellt, steht vorher oder nachher genau dort. Die Hand hat es sofort vergessen, sonst blitzt es beim naechsten Griff noch einmal auf */ if (q.dt[s] === 9) this.dingAlt[s] = OHNE; /* und taucht beim nächsten Werkzeug nicht noch einmal auf */ } if (q.dt[s] < 0.4) { const v = q.dt[s] += dt; q.weg[s] += dt; war = this.dingAlt[s]; noch = a >= DYN && !o.hart ? 1 - q.weg[s] / 0.16 : 0; da = px < FERN || o.hart ? 1 : Math.min(1, Math.max(0, (v - 0.05) / 0.18)); } } }
    if (o.dazu) this.put(this.tools[o.dazu], x, y, z, yaw, a, b, m, size, team, seed, vis, sf, sl); // was auf dem Werkzeug liegt, kommt und geht im selben Augenblick
    for (let i = 0; i < T.length; i++) { const v = da < 1 && !(this.glatt[s] && !this.schlag.has(T[i])) ? (war.includes(T[i]) ? Math.max(da, noch) : da) * vis : vis; if (v > 0.004) this.put(T[i], x, y, z, yaw, a, b, m, size, team, seed, v, sf, sl); }
    if (noch > 0.004) for (let i = 0; i < war.length; i++) if (!T.includes(war[i])) this.put(war[i], x, y, z, yaw, a, b, m, size, team, seed, noch * vis, sf, sl);
  }
  // Werkzeuge eines einzelnen Schritts (o.wz), auch eine Last, mit der er arbeitet (Handkorb). Die Listen stehen in den Daten und ändern sich nie, darum je Liste nur einmal auflösen
  werkzeug(L) { let T = (this.wz ||= new Map()).get(L); if (!T) this.wz.set(L, T = L.map(p => this.tools[p] || this.loads[p]?.g).filter(Boolean)); return T; }
  put(g, x, y, z, yaw, a, b, m, size, team, seed, vis, sf, sl) {
    if (g.L === null) g.open(); if (this.wer > 0) seed += this.wer + (g.schnitt || 0); const l = g.L[this.lod]; let w = 0; if (this.alt >= 0) { const v = g.L[this.alt]; if (v !== l) { w = this.w; this.lege(v, x, y, z, yaw, a, b, m, size, team, seed, vis, sf, sl, -w); } } this.lege(l, x, y, z, yaw, a, b, m, size, team, seed, vis, sf, sl, w);
  }
  lege(g, x, y, z, yaw, a, b, m, size, team, seed, vis, sf, sl, w) {
    if (w !== 0 || vis < 0.996) g.blass = true; const n = g.n++; if (n === 0) this.touched.push(g); if (n >= g.cap) g.grow(g.cap * 2); const d = g.d, i = n * STRIDE, f = Math.fround;
    const fx = f(x), fy = f(y), fz = f(z), fyaw = f(yaw), fa = f(a), fb = f(b), fm = f(m), fsz = f(size), t0 = f(team[0]), t1 = f(team[1]), t2 = f(team[2]), fsd = f(seed), fv = f(vis), fsf = f(sf), fsl = f(sl), fw = f(w);
    if (!g.dirty && (n >= g.prevN || d[i] !== fx || d[i + 1] !== fy || d[i + 2] !== fz || d[i + 3] !== fyaw || d[i + 4] !== fa || d[i + 5] !== fb || d[i + 6] !== fm || d[i + 7] !== fsz || d[i + 8] !== t0 || d[i + 9] !== t1 || d[i + 10] !== t2 || d[i + 11] !== fsd || d[i + 12] !== fv || d[i + 13] !== fsf || d[i + 14] !== fsl || d[i + 15] !== fw)) g.dirty = true;
    d[i] = fx; d[i + 1] = fy; d[i + 2] = fz; d[i + 3] = fyaw; d[i + 4] = fa; d[i + 5] = fb; d[i + 6] = fm; d[i + 7] = fsz; d[i + 8] = t0; d[i + 9] = t1; d[i + 10] = t2; d[i + 11] = fsd; d[i + 12] = fv; d[i + 13] = fsf; d[i + 14] = fsl; d[i + 15] = fw;
  }

  // Was gerade keiner in der Hand hat. ruht(): eine Last genau dort, wo sie nach setz steht und vor heb gestanden hat: Es ist dasselbe Netz in der tiefsten Haltung dessen, der sie an (x, z) mit Blick yaw abgesetzt hat, darum springt beim Loslassen nichts. stueck(): ein einzelnes Stueck aus DINGE (props.js), aufrecht an seinem Ort
  weite(x, y, z, size) { let px = 1e9; if (this.kf > 0) { const dx = x - this.kx, dy = y - this.ky, dz = z - this.kz; px = size * this.kf / Math.sqrt(dx * dx + dy * dy + dz * dz); } this.lod = this.fest ?? (this.kf > 0 ? this.stufe(px * 0.6, -1) : 0); this.alt = -1; this.w = 0; }
  ruht(kind, last, tief, x, y, z, yaw, mass = 1, seed = 0.37, vis = 1) {
    if (last === 'wild') { this.weite(x, y, z, mass); return zeigeWild(this, kind, x, y, z, yaw, mass, vis); }
    const k = (this.main[kind] || this.main.peasant).k, l = this.loads[last]; if (!l || k.C.S === undefined) return; const e = ((tief > 0.25 && hoehe(k.C, l.mode, tief)) || k.C[l.mode])[ANIM.setz], i = (e.n - 1) * 0.5, a = e.row + Math.floor(i), size = mass * k.scale;
    this.weite(x, y, z, size); this.put(l.g, x, y, z, yaw, a, a + 1, i % 1, size, WHITE, seed, vis, 0, 0);
  }
  stueck(name, x, y, z, yaw, size = 1, seed = 0.37, vis = 1) { const g = this.dinge[name]; if (!g) return; this.weite(x, y, z, 1); this.put(g, x, y, z, yaw, BANK.ding, BANK.ding, 0, size, WHITE, seed, vis, 0, 0); }

  end() {
    this.fuss.fertig();
    if (this.raeder.wagen.size) this.raeder.ende(this.tick);
    { const L = this.tafel.lagen; if (L.size) { for (const l of L) this.dyn.addLayerUpdate(l); this.dyn.needsUpdate = true; L.clear(); } }
    const S = this.stats, prev = this.prevTouched, cur = this.touched; let inst = 0, draws = 0, tris = 0, wurf = 0;
    for (let i = 0; i < prev.length; i++) { const g = prev[i]; if (!g.mesh || !g.mesh.parent) continue; if (g.n === 0) { g.geo.instanceCount = g.wurf.geometry.instanceCount = 0; g.mesh.visible = g.wurf.visible = false; g.prevN = 0; } }
    prev.length = 0;
    for (let i = 0; i < cur.length; i++) {
      const g = cur[i], n = g.n;
      g.geo.instanceCount = g.wurf.geometry.instanceCount = n; g.mesh.visible = true; g.wurf.visible = !g.still;
      this.stoff(g);
      g.mesh.renderOrder = g.blass ? 0 : -1;
      if (g.dirty || n !== g.prevN) { g.range.count = n * STRIDE; g.buf.needsUpdate = true; g.prevN = n; }
      inst += n; draws++; tris += n * g.tris; wurf += n * g.wurfTris;
      if (g.minLod >= 1 && !g.still && g.group !== null) this.fern.nimm(g.group, g);
    }
    this.prevTouched = cur; this.touched = prev;
    this.fern.fertig();
    S.instances = inst; S.draws = draws; S.tris = tris; S.schatten = wurf; if (tris + wurf > BUDGET) this.druck = Math.min(1.8, this.druck * 1.03); else if (this.druck > 1 && tris + wurf < BUDGET * 0.8) this.druck = Math.max(1, this.druck * 0.995);
    if (this.tick % 240 === 0) for (const [id, s] of this.slot) if (this.mem.seen[s] < this.tick - 120) { this.slot.delete(id); this.free.push(s); this.weiche.los(s * 2); this.weiche.los(s * 2 + 1); this.ding[s] = null; } // Verschwundene vergessen
  }
  // Das Material ohne discard, solange in dieser Stufe niemand blendet (skin.js). Ab Detailstufe 2 gilt die Fernfassung ohne Tangentenrahmen und Faltenrelief. Steht das Fernglas einer Szene davor (scene-detail.js), bleibt es bei dessen Material
  stoff(g) {
    const voll = g.leute ? this.mat : this.tiere, fest = g.leute ? this.matFest : this.tiereFest,
      vollF = g.leute ? this.matFern : this.tiereFern, festF = g.leute ? this.festFern : this.tiereFestFern,
      m = g.mesh.material;
    if (m !== voll && m !== fest && m !== vollF && m !== festF) return;
    const normal = voll === (g.leute ? BANK.mat : BANK.tiere);
    g.mesh.material = normal ? (g.minLod >= 2 ? (g.blass ? vollF : festF) : (g.blass ? voll : fest)) : voll;
  }
  phase(id) { const s = this.slot.get(id); return s !== undefined && this.mem.gang[s] && this.mem.seen[s] >= this.tick - 2 ? this.mem.way[s] : undefined; } // Doppelschritte der gehenden Figur id, sonst undefined (leben.js)
  // Uebersicht fuer Pruefungen: Dreiecke je Gruppe
  report() { return Object.fromEntries(this.groups.filter(g => g.L).map(g => [g.id, g.tris])); }
  stufen() { return Object.fromEntries(this.groups.filter(g => g.L).map(g => [g.id, g.L.map(l => l.tris)])); }
  dispose() { for (const v of this.vorab) v.weg(); ANSICHTEN.delete(this); this.raeder.ende(); this.arbeitsposen.frei(); this.weiche.ende(); this.fuss.weg(); this.fern.weg(); this.root.removeFromParent(); for (const g of this.groups) if (g.L) for (const l of new Set(g.L)) l.weg(); }
}
export const FIGURE_KINDS = [...KINDS.civ, ...KINDS.mil, ...KINDS.beast], FIGURE_LOADS = CARRY;
