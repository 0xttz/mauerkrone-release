// Regie des Fechtbodens: haelt Ort und Zeit, laesst eine Figur Bewegungen zeigen, Truppen mit der echten Simulation kaempfen und den Spieler selbst fechten.
// Vertrag und Beispiele: docs/FECHTBODEN.md, Abschnitt 4.2. Zugleich „Leiter“ fuer die Buehne: dieselben Felder wie Game (js/game.js).
//   const R = regie(game, stage);  await R.bau(p => …);  R.an();  …  R.aus();
import { Platz, welt, MITTE, ORTE } from './fechtboden-platz.js';
import { UNITS } from '../data/units.js';
import { ANIM } from '../data/kinds.js';
import { GRADES, SCHOOLS, IMPACT, school, trained } from '../data/drill.js';
import { animInfo } from '../render/figures.js';
import { teamRGB } from '../render/buildings.js';
import { swing, reachOf } from '../sim/army.js';
import { TAKTE, PATT, leitern } from '../sim/drill-probe.js';
import { FechtKlang } from './fechtboden-klang.js';
import { stich } from './fechtboden-zeichner.js';

const { PI, sin, cos, min, max, hypot, atan2, abs, ceil, sqrt } = Math, TPS = 10, kl = (v, a, b) => min(b, max(a, v)), dreh = (a, b, k) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return a + d * k; };
const STURM = { x: 32.5, z: 60, x0: 26, x1: 38 }; // Sturmabschnitt der Hofmauer: Mitte, aeussere Reihe, erste und letzte Kachel
const WARTE = [[37.4, 46.5], [36.7, 47.3]]; // hier stehen die Uebungspartner, bis sie gebraucht werden, der des Vorfuehrers und der des zweiten Mannes. Sieht die Kamera den Platz, weichen sie nach links aus dem Bild (warte)
const VORN = 46.8, LIEGT = 0.2; // Reihe vor den Pfaehlen: Paare zu zweit, Fallen, Verwundete. LIEGT: So weit rueckt ein Liegender nach hinten, damit die Haltung an das Fallen anschliesst
const HILFE = { ladder: 'ladder', engineer: 'hammer', sapper: 'dig', medic: 'bless' }; // was Handwerker statt eines Angriffs vorfuehren
export const TRUPPEN = ['militia', 'spearman', 'pikeman', 'halberdier', 'maceman', 'swordsman', 'lightcav', 'knight', 'archer', 'xbowman', 'pavisier', 'monk', 'axeman', 'climber', 'javelin', 'ranger', 'firebug', 'banner', 'medic', 'ladder', 'engineer', 'sapper'];

// ---------- eine Figur auf dem Boden ----------
class Figur {
  constructor(id, pl) { this.id = 9e6 + id; this.pl = pl; this.t = 'swordsman'; this.s = 0; this.gr = 0; this.x = 0; this.z = 0; this.y = 0; this.yaw = PI / 2; this.blick = PI / 2; this.anim = 'idle'; this.zt = 0; this.sicht = 1; this.da = 1; this.seed = 0.37; this.tempo = 1; this.heb = 0; }
  spiel(a, zt = 0) { this.anim = a; this.zt = zt; }
}

let EINE = null;
export const regie = (game, stage) => (EINE && EINE.stage === stage ? EINE : (EINE = new Regie(game, stage)));
export class Regie {
  constructor(game, stage) {
    this.game = game; this.stage = stage; this.world = null; this.me = 0; this.alpha = 0; this.speed = 2; this.paused = false; this.sel = { units: [], bld: 0, wall: null }; this.hover = null; this.mode = null; this.audio = null; this.fns = new Map(); this.offen = false;
    this.tempo = 1; this.art = 'uebung'; this.acc = 0; this.uhr = 0; this.zug = null; this.wieder = false; this.lage = null; this.halten = 0; this.soll = 1; this.frei = null; this.ich = new Figur(1, 0); this.er = new Figur(2, 1); this.er.t = 'swordsman'; this.zwei = new Figur(3, 0); this.er2 = new Figur(4, 1); this.er2.seed = 0.81; this.zwei.da = this.er2.da = 0; this.paar = false; this.pfahl2 = ORTE.pfahl2; this.duell = null; this.folge = null; this.klang = new FechtKlang(() => this.game.audio);
  }
  get settings() { return { ...this.game.settings, healthBars: this.art === 'kampf' ? 'all' : 'hurt', daylight: 'day' }; }
  on(ev, fn) { (this.fns.get(ev) || this.fns.set(ev, new Set()).get(ev)).add(fn); return () => this.fns.get(ev)?.delete(fn); }
  melde(ev, a) { for (const f of [...(this.fns.get(ev) || [])]) try { f(a); } catch (e) { console.error('[fechtboden ' + ev + ']', e); } }

  // ---------- Auf- und Abbau ----------
  // Beim ersten Mal rund eine Sekunde, danach sofort. Waehrenddessen ruht das Bild dahinter
  async bau(progress = () => { }) { if (this.platz) return this; if (this.baut) return this.baut; const G = this.game, vor = G.gast; G.gast = { frame() { } }; this.baut = (async () => { this.world = welt(0, 1); const P = this.platz = await Platz.bau(this.stage, this, progress); P.gaeste = () => this.gaeste(); P.verstecken(); this.H = (x, z) => P.boden(x, z); this.grund(); return this; })(); try { return await this.baut; } finally { this.baut = null; if (!this.offen) G.gast = vor || null; } }
  an() { if (this.offen || !this.platz) return; this.offen = true; this.audio = this.game.audio; this.klang.bereite(); this.platz.anpassen(this.game.settings); this.platz.zeigen(); this.game.gast = this; this.tempo = this.soll = 1; this.setzArt('uebung', true); }
  aus() { if (!this.offen) return; this.offen = false; this.klang.still(); this.noch(true); this.platz.verstecken(); if (this.game.gast === this) this.game.gast = null; }
  setzArt(a, hart) { if (this.art === a && !hart) return; this.art = a; this.zug = null; this.letzter = null; this.folge = null; this.halten = 0; this.tempo = this.soll; this.noch(true); this.duell = null; this.grund(); this.kamera(a === 'kampf' ? 'platz' : a === 'duell' ? 'seite' : 'nah', hart ? 0 : 0.9); this.melde('art', a); }
  grund() { // Grundstellung: Figur in der Mitte, Pfahl zur Rechten, Partner links
    const i = this.ich, e = this.er, P = ORTE; i.x = P.mitte[0]; i.z = P.mitte[1]; i.yaw = i.blick = PI / 2 - 0.25; i.heb = 0; i.da = this.art === 'kampf' ? 0 : 1; i.spiel('idle'); [e.x, e.z] = this.art === 'uebung' ? this.warte(0) : P.partner; e.yaw = e.blick = this.art === 'uebung' ? 2.3 : PI / 2; e.heb = 0; e.da = this.art === 'uebung' ? 1 : 0; e.spiel('idle'); this.weg = null; this.anMauer = false; this.wartet();
  }

  // Warteplatz ausserhalb des Bilds, nur die Kamera ueber den ganzen Platz darf sie zeigen
  warte(n) {
    const [x0, z] = WARTE[n], c = this.platz?.rig, t = c?.t; if (!t || this.blick === 'platz') return WARTE[n]; const b = Math.tan(t.fov * PI / 360) * c.camera.aspect, s = sin(t.yaw), k = cos(t.yaw), l = cos(t.pitch) * t.dist, q = c.soll.x * b * t.dist, X = t.x - s * l + k * q, Z = t.z - k * l - s * q;
    for (let x = x0; x > 30; x -= 0.25) { const vor = (x - X) * s + (z - Z) * k, quer = (z - Z) * s - (x - X) * k; if (vor < 0 || abs(quer) > vor * b + 0.6) return [x, z]; } return [30, z];
  }
  wartet() { const e = this.er2; [e.x, e.z] = this.warte(1); e.yaw = e.blick = 2.3; e.spiel('idle'); }

  // ---------- Uebung ----------
  zeig(o) { const i = this.ich; if (!o) { i.da = this.er.da = this.er2.da = 0; this.zug = this.letzter = null; this.weg = null; return null; } if (this.art !== 'kampf') i.da = 1; const neu = o.t !== undefined && o.t !== i.t; Object.assign(i, { t: o.t ?? i.t, s: o.s ?? (neu ? 0 : i.s), gr: o.gr ?? i.gr, nam: o.nam ?? null, seed: o.seed ?? i.seed }); if (o.farbe !== undefined) this.world.pl[0].color = o.farbe; if (!SCHOOLS[i.t]) i.s = 0; this.er.t = UNITS[i.t].mount ? 'spearman' : UNITS[i.t].rng || HILFE[i.t] ? 'swordsman' : i.t; this.er.s = 0; this.er2.t = this.er.t; this.world.zeigt = [UNITS[i.t].kind, UNITS[this.er.t].kind]; this.ruecken(); if (this.paar && !SCHOOLS[i.t]) { this.paar = false; this.platz.paar?.(false); this.melde('paar', false); } this.zweiter(); if (this.art === 'uebung') { this.zug = this.letzter = null; if (neu) { this.grund(); this.kamera(this.blick === 'platz' ? 'nah' : this.blick || 'nah', 0.7); } else i.spiel('guard'); } this.melde('figur', i); return i; }
  get d() { return trained(this.ich.t, this.ich.s, this.ich.gr); }
  // Beide Schulen nebeneinander: Der zweite Mann zeigt zur selben Zeit dieselbe Bewegung in der anderen Schule, an seinem eigenen Pfahl
  get anders() { const s = this.ich.s; return !SCHOOLS[this.ich.t] ? 0 : s === 1 ? 2 : 1; }
  zuZweit(an) { an = !!an && !!SCHOOLS[this.ich.t] && this.art === 'uebung'; if (this.paar === an) return an; this.paar = an; this.zweiter(); this.platz.paar?.(an); this.kamera(this.blick, 0.7); this.melde('paar', an); return an; }
  zweiter() { const i = this.ich, q = this.zwei, an = this.paar && !!SCHOOLS[i.t] && i.da; if (an) Object.assign(q, { t: i.t, s: this.anders, gr: i.gr, nam: null, seed: 0.62 }); if (an && !q.da) { q.x = min(i.x, ORTE.mitte[0]) - 2.5; q.z = i.z; q.heb = q.vor = 0; q.yaw = q.blick = i.yaw; this.er2.t = this.er.t; this.wartet(); } q.da = this.er2.da = an ? 1 : 0; if (!an) { q.x = -99; return; } q.spiel('guard'); }
  // Zweiter Pfahl: so weit links vom ersten, dass der erste Mann samt Schaft oder Ross dazwischen passt. Gilt fuer alle Angriffe der Truppe, damit er stehen bleibt, solange sie uebt
  ruecken() { const t = this.ich.t; let D = 0; for (const s of SCHOOLS[t] ? [0, 1, 2] : [0]) for (const id of ['hieb', 'hieb2', 'meister']) D = max(D, this.standAn({ t, s, gr: 3 }, id).weit); this.pfahl2 = [ORTE.pfahl[0] - max(2.7, D + (UNITS[t].mount ? 2.2 : 1.45)), ORTE.pfahl2[1]]; this.platz.dinge?.ruecke?.(this.pfahl2[0]); }
  // Wer uebt mit wem?
  get paare() { return this.zwei.da ? [[this.ich, this.er], [this.zwei, this.er2]] : [[this.ich, this.er]]; }
  // Welche Bewegungen kann diese Truppe? [{ id, n, taste, icon, art: 'schleife' | 'einmal', ort, ab }]
  moves(t = this.ich.t, s = this.ich.s) {
    const d = UNITS[t], S = school(t, s), rng = d.rng, h = HILFE[t], L = []; const m = (id, n, taste, icon, art, o) => L.push({ id, n, taste, icon, art, ...o });
    m('steh', 'Stehen', 'KeyT', 'halten', 'schleife'); if (!h || h === 'dig') m('hut', 'Hut', 'KeyU', 'verteidigen', 'schleife'); m('geh', d.mount ? 'Traben' : 'Gehen', 'KeyG', 'move', 'schleife'); m('renn', d.mount ? 'Anreiten' : 'Rennen', 'KeyR', 'vorruecken', 'schleife');
    if (rng) m('schuss', d.rtype === 'javelin' || d.rtype === 'fire' ? 'Werfen' : 'Schießen', 'KeyF', 'ziel', 'einmal'); if (h) m('werk', { ladder: 'Leiter tragen', hammer: 'Hämmern', dig: 'Graben', bless: 'Versorgen' }[h], 'KeyF', { ladder: 'leiter', hammer: 'engineer', dig: 'graben', bless: 'heal' }[h], 'schleife');
    if (!h && t !== 'firebug') { m('hieb', 'Angreifen', 'KeyH', 'angreifen', 'einmal'); if (S?.blow.hew2) m('hieb2', 'Zweiter Angriff', 'KeyJ', 'angriff', 'einmal'); } if (S && S.blow && Object.keys(S.blow).length && !S.feat.immer) m('meister', S.feat.n, 'KeyM', 'star', 'einmal', { ab: 3 });
    if (!h || h === 'dig') { m('abwehr', 'Abwehren', 'KeyB', 'guard', 'einmal'); m('treffer', 'Getroffen werden', 'KeyN', 'hit', 'einmal'); } if (!d.mount) m('klettern', 'Klettern', 'KeyK', 'leiter', 'einmal'); m('gruss', 'Grüßen', 'KeyV', 'krone', 'einmal'); if (!d.mount) m('jubel', 'Jubeln', 'KeyY', 'laune3', 'einmal'); m('fall', 'Fallen', 'KeyX', 'fehlt', 'einmal'); return L;
  }
  // Angriffsbewegung und Takte bis zum Aufprall fuer eine Truppe
  hiebVon(f, nr = 1) { const S = school(f.t, f.s), d = UNITS[f.t]; if (S?.blow.hew) { const a = nr === 3 ? 'feat' : nr === 2 ? 'hew2' : 'hew'; return [a, S.blow[a] / TPS]; } if (nr === 3 && S?.blow.feat) return ['feat', S.blow.feat / TPS]; const a = swing[d.type] || 'smash'; return [a, (IMPACT.slot[f.t] ?? IMPACT[a] ?? 3) / TPS]; }
  // Abstand zum Pfahl und Winkel, um den der Mann sich dafuer dreht: Der Stoss einer Stangenwaffe endet im Stroh, statt hinten wieder herauszukommen
  standAn(f, id) {
    const d = trained(f.t, f.s, f.gr), nah = kl(reachOf(d) - 0.12, 0.72, 1.5) * (d.mount ? 0.95 : 0.92), S = stich(f.t, f.s, this.hiebVon(f, id === 'hieb2' ? 2 : id === 'meister' ? 3 : 1)[0]); return { weit: max(nah, (S?.weit || 0) - 0.1), dreh: S && id !== 'hut' ? kl(S.dreh, -0.5, 0.5) : 0 };
  }
  info(f, a) { return animInfo(UNITS[f.t].kind, a, f.s); }
  // Baut den Ablauf einer Bewegung: Spuren je Figur [[Beginn, Bewegung]…], Ereignisse [[Zeit, Funktion]…]. Alles haengt nur von der Zeit ab, deshalb laesst sich frei vor- und zurueckschieben
  ablauf(id, i = this.ich) {
    const e = i === this.zwei ? this.er2 : this.er, d = trained(i.t, i.s, i.gr), m = this.moves(i.t, i.s).find(q => q.id === id); if (!m) return null; const A = { id, n: m.n, anim: '', dur: 1, hit: null, ich: [], er: [[0, 'idle']], tu: [], ort: 'frei', schleife: m.art === 'schleife' }, F = this.platz.fx, y = () => this.H(i.x, i.z); const eins = (a, ort) => { const q = this.info(i, a); A.anim = a; A.ich = [[0, a]]; A.dur = q.dur; A.hit = q.hit; A.ort = ort; };
    switch (id) {
      case 'steh': eins('idle', 'frei'); break; case 'hut': eins('guard', 'pfahl'); break; case 'geh': eins('walk', 'rund'); A.lauf = d.mount ? 1.9 : max(1.15, min(1.7, d.spd * 0.75)); if (d.mount) A.anim = 'ride', A.ich = [[0, 'ride']]; break; case 'renn': eins(d.mount ? 'charge' : 'run', 'rund'); A.lauf = d.mount ? 4.6 : max(2.4, d.spd * 1.15); break;
      case 'werk': { const h = HILFE[i.t]; if (h === 'ladder') { eins('walk', 'rund'); A.lauf = 1.5; } else { eins(h, { bless: 'pflege', hammer: 'werkbank', dig: 'stollen' }[h]); if (h !== 'bless') A.tu.push([A.hit ?? A.dur * 0.5, () => { this.ton(h, i); if (h === 'hammer') F.burst('chips', i.x + 0.5, y() + 0.44, i.z, { s: 0.4 }); else F.burst('dust', i.x + 0.3, y() + 0.05, i.z, { s: 0.2 }); }]); } break; }
      case 'hieb': case 'hieb2': case 'meister': { const nr = id === 'hieb' ? 1 : id === 'hieb2' ? 2 : 3, [a, n] = this.hiebVon(i, nr); if (nr === 3 && d.rng) { this.schussAblauf(A, 'feat', i); break; } eins(a, 'pfahl'); A.hit = A.hit ?? n; const R = i === this.zwei ? this.pfahl2 : ORTE.pfahl; A.tu.push([max(0, A.hit - 0.16), () => { this.ton('schwung', i); if (nr === 3) this.ton('anstrengung', i); }], [A.hit, () => { this.ton('holz', i); F.burst('chips', R[0] - 0.1, y() + 0.62, R[1], {}); F.burst('dust', R[0] - 0.05, y() + 0.05, R[1], { s: 0.25 }); this.platz.rig.shake(nr === 3 ? 0.34 : 0.2); this.platz.stoss?.(i === this.zwei ? 'pfahl2' : 'pfahl', i, nr); this.melde('treffer', { nr }); }]); break; }
      case 'schuss': this.schussAblauf(A, '', i); break;
      case 'abwehr': case 'treffer': { const [a, n] = this.hiebVon(e), q = this.info(e, a), h = q.hit ?? n, b = id === 'abwehr' ? 'parry' : 'flinch', r = this.info(i, b), t1 = max(0, h - (id === 'abwehr' ? min(0.14, (r.hit ?? 0.12)) : 0.01)); A.anim = b; A.ort = 'partner'; A.dur = max(q.dur, t1 + r.dur); A.hit = h; A.ich = t1 > 0.02 ? [[0, 'guard'], [t1, b]] : [[0, b]]; A.er = [[0, a]]; if (t1 + r.dur < A.dur - 0.02) A.ich.push([t1 + r.dur, 'guard']); if (q.dur < A.dur - 0.02) A.er.push([q.dur, 'guard']); A.tu.push([max(0, h - 0.16), () => this.ton('schwung', e)], [h, () => { const X = (i.x + e.x) / 2, Z = (i.z + e.z) / 2; this.ton(id === 'abwehr' ? 'abwehr' : 'fleisch', i, e); if (id === 'treffer') this.ton('schmerz', i); F.burst('hit', X, y() + 0.66, Z, {}); this.platz.rig.shake(0.24); this.melde(id === 'abwehr' ? 'abwehr' : 'treffer', {}); }]); break; }
      case 'klettern': { A.anim = 'climb'; A.ort = 'mauer'; const hoch = this.platz.mauerHoehe(), v = 1.15, t = hoch / v; A.dur = t * 2 + 1.6; A.ich = [[0, 'climb'], [t, 'idle'], [t + 1.6, 'climb']]; A.heb = q => (q < t ? q * v : q < t + 1.6 ? hoch : hoch - (q - t - 1.6) * v); A.vor = q => (q > t - 0.05 && q < t + 1.6 ? 1 : 0); break; }
      case 'gruss': eins('salute', 'frei'); A.tu.push([A.dur * 0.5, () => this.ton('gruss', i)]); break; case 'jubel': { eins('cheer', 'frei'); A.dur *= 3; break; } case 'fall': { const q = this.info(i, 'fall'); A.anim = 'fall'; A.ort = 'vorn'; A.dur = q.dur + 1.7; A.hit = q.hit; A.ich = [[0, 'fall'], [q.dur, 'dead']]; A.tu.push([q.hit ?? 0.9, () => { this.ton('sturz', i); F.burst('dust', i.x, y() + 0.05, i.z, { s: 0.5 }); this.platz.rig.shake(0.2); }]); break; }
    } return A;
  }
  schussAblauf(A, feat, i = this.ich) { // Bogen und Armbrust: anlegen, loesen, nachladen. Werfer: ausholen, werfen
    const d = trained(i.t, i.s, i.gr), wurf = d.rtype === 'javelin' || d.rtype === 'fire', bolt = d.rtype === 'bolt', a = feat || (wurf ? 'throw' : bolt ? 'xshoot' : 'shoot'), q = this.info(i, a), vor = wurf ? 0 : 0.75, S = school(i.t, i.s), n = wurf ? (S?.blow.throw ?? IMPACT.throw) / TPS : q.hit ?? 0.1, los = vor + (wurf ? q.hit ?? n : n), Z = d.rtype === 'fire' ? ORTE.feuer : ORTE.scheibe; A.anim = a; A.ort = 'scheibe'; A.hit = los; A.ziel = Z; A.ich = vor ? [[0, 'aim'], [vor, a]] : [[0, a]]; let t = vor + q.dur;
    if (bolt && !feat) { const x = this.info(i, 'xload'); A.ich.push([t, 'xload']); t += x.dur; } A.dur = t + 0.15; if (!wurf) A.ich.push([t, 'aim']); const doppelt = (feat ? S?.feat.z?.twin : 0) || S?.z.twin ? 2 : 1;
    if (!wurf) A.tu.push([0.05, () => this.ton('spannen', i)]);
    A.tu.push([los, () => { const y = this.H(i.x, i.z), e = hypot(Z[0] - i.x, Z[1] - i.z), T = max(0.12, e / ({ arrow: 23, bolt: 30, javelin: 15, fire: 9.5 }[d.rtype] || 20)); this.ton(bolt ? 'armbrust' : wurf ? 'wurf' : 'bogen', i); for (let k = 0; k < doppelt; k++) { const s = () => (Math.random() - 0.5) * 0.34; this.platz.fx.projectile(d.rtype, [i.x + sin(i.yaw) * 0.3, y + 0.8, i.z + cos(i.yaw) * 0.3], [Z[0] + s() * 0.4, y + (d.rtype === 'fire' ? 0.05 : 0.78 + s()), Z[1] + s()], T + k * 0.08, { fire: d.rtype === 'fire' ? 1 : 0, hit: d.rtype === 'fire' ? 'none' : 'wall', stick: d.rtype !== 'fire' }); } this.spaeter(T, () => { this.ton(d.rtype === 'fire' ? 'fire_hit' : 'stroh', { x: Z[0], z: Z[1] }); if (d.rtype === 'fire') this.platz.fx.burst('firehit', Z[0], y + 0.05, Z[1], { r: 1 }); this.melde('treffer', {}); }); }]);
  }
  spaeter(t, f) { (this.termine ||= []).push({ t: this.uhr + t, f }); }
  // Bewegung starten. o.schleife: einmalige Bewegungen wiederholen sich
  tu(id, o = {}) { if (this.art !== 'uebung') return false; const A = this.ablauf(id); if (!A) return false;
    if (this.paar) { // gemeinsame Uhr: Wer frueher fertig ist, steht so lange in der Hut
      const B = this.ablauf(id, this.zwei); if (B) { if (!A.schleife) { const T = max(A.dur, B.dur); for (const q of [A, B]) if (q.dur < T - 0.01) for (const L of A.ort === 'partner' ? [q.ich, q.er] : [q.ich]) if (L[L.length - 1][1] !== 'guard') L.push([q.dur, 'guard']); A.dur = B.dur = T; } A.zwei = B; A.tu = [...A.tu, ...B.tu].sort((p, q) => p[0] - q[0]); }
    } if (this.tempo === 0) this.tempo = this.soll; this.wieder = o.schleife ?? this.wieder; this.halten = 0; this.zug = this.letzter = null; this.termine = []; this.klang.still(); const z = { id, n: A.n, anim: A.anim, dur: A.dur, hit: A.hit, t: 0, A, k: 0, spur: this.spur(A), zwei: A.zwei ? { hit: A.zwei.hit, spur: this.spur(A.zwei) } : null }; this.geh(A.ort, () => { this.zug = z; this.platzZwei(A); this.melde('zug', z); }, A); if (!this.zug) this.melde('bald', z); if (this.anMauer !== (A.ort === 'mauer')) { this.anMauer = !this.anMauer; this.kamera(this.blick); } this.melde('wahl', id); return true; }
  // Zeitpunkt der laufenden Bewegung von Hand stellen (Zeitleiste). Die Uhr steht, bis tempo wieder groesser null ist
  schieb(t) { if (this.weg) this.sofort(); if (!this.zug && this.letzter) { this.zug = this.letzter; this.melde('zug', this.zug); } const z = this.zug; if (!z) return; if (this.tempo) this.klang.still(); this.tempo = 0; this.termine = []; if (this.rund) { this.ich.zt = z.t = kl(t, 0, z.dur - 1e-3); if (this.ich.anim !== z.A.anim) this.ich.anim = z.A.anim; if (z.A.zwei) this.zwei.zt = z.t; this.melde('zeit', z); return; } z.t = kl(t, 0, z.dur - 1e-3); z.k = z.A.tu.filter(e => e[0] <= z.t).length; this.stell2(z); this.melde('zeit', z); }
  weiter(tempo) { if (tempo) this.soll = tempo; this.tempo = this.soll; if (!this.zug && this.letzter) this.tu(this.letzter.id); }
  // Ohne Umweg an den Platz der Bewegung (beim Ziehen an der Zeitleiste)
  sofort() { const w = this.weg, i = this.ich; if (!w) return; this.weg = null; i.x = w.x; i.z = w.z; i.heb = i.vor = 0; i.yaw = i.blick = w.yaw; w.dann(); if (w.ort === 'partner' || w.ort === 'pflege') for (const [f, e] of this.paare) { const q = this.beiMann(f, w.ort), a = w.ort === 'pflege' ? this.lager(f) : ''; e.x = q.x - (a === 'sleep' ? LIEGT : 0) * sin(q.yaw); e.z = q.z; e.yaw = e.blick = q.yaw; e.auf = false; if (a) e.spiel(a); } }
  // Stehen die Partner in Reichweite?
  get armlang() { return max(reachOf(UNITS[this.er.t]) * 0.92, (this.zuStoss?.weit || 0) - 0.06); }
  get zuStoss() { return stich(this.er.t, 0, this.hiebVon(this.er)[0]); }
  bereit(ort) { return this.paare.every(([f, e]) => (ort === 'pflege' ? e.anim === this.lager(f) : hypot(f.x - this.armlang - e.x, f.z - e.z) < 0.3)); }
  // Platz des Partners bei seinem Mann: als Gegner auf Armlaenge, als Verwundeter vor den Haenden des Feldschers. Wer kniend verbindet, hat ihn liegen, sonst kauert er
  beiMann(f, ort) { return ort === 'pflege' ? { x: f.x - 0.6, z: f.z, yaw: PI / 2 } : { x: f.x - this.armlang, z: f.z, yaw: PI / 2 - kl(this.zuStoss?.dreh || 0, -0.5, 0.5) }; }
  lager(f) { return f.s === 1 ? 'sleep' : 'ill'; }
  // [[Beginn, Bewegung, Dauer], …] der eigenen Figur, dazu je Zeitpunkt { anim, u } mit u = 0..1 in dieser Bewegung
  spur(A) { return A.ich.map(([t, a], i) => [t, a, (A.ich[i + 1]?.[0] ?? A.dur) - t]); }
  haltung(t, z = this.zug || this.letzter, f = this.ich) { if (!z) return null; let q = z.spur[0]; for (const e of z.spur) if (t >= e[0] - 1e-6) q = e; const d = this.info(f, q[1]), u = (t - q[0]) / d.dur; return { anim: q[1], u: d.loop ? u - Math.floor(u) : kl(u, 0, 1) }; }
  // Figur an ihren Platz fuer diese Bewegung bringen: drehen, noetigenfalls hingehen
  geh(ort, dann, A) {
    const i = this.ich, d = this.d, P = ORTE; let x = P.mitte[0], z = P.mitte[1], yaw = PI / 2 - 0.25; const zu = Q => atan2(Q[0] - x, Q[1] - z);
    const S = this.standAn(i, A.id); this.rahme(ort === 'pfahl' ? 0.22 + (S.weit - 0.81) * 0.5 : ort === 'partner' ? -0.49 * this.armlang : ort === 'pflege' ? -0.4 : ort === 'werkbank' || ort === 'stollen' ? 0.4 : 0.22, ort === 'pfahl' ? max(1, 1 + (S.weit - 1.05) * 0.5) : ort === 'partner' ? max(1, this.armlang / 1.15) : 1);
    if (ort === 'pfahl') { x = P.pfahl[0] - S.weit; z = P.pfahl[1]; yaw = PI / 2 - S.dreh; } else if (ort === 'partner') { yaw = zu(P.partner); if (this.paar) { z = VORN; yaw = -PI / 2; } } else if (ort === 'vorn') z = VORN; else if (ort === 'pflege') { z = VORN; yaw = -PI / 2; } else if (ort === 'werkbank' || ort === 'stollen') [x, z, yaw] = P[ort]; else if (ort === 'scheibe') { const Q = A.ziel; x = Q[0] - (A.ziel === P.feuer ? 5.5 : 7.5); z = Q[1]; yaw = zu(Q); } else if (ort === 'mauer') { x = P.mauer[0]; z = P.mauer[1]; yaw = P.mauer[2]; } else if (ort === 'rund') { this.weg = null; this.rund = { a: atan2(i.x - P.rund[0], (i.z - P.rund[1]) * 1.8) }; i.blick = i.yaw; return dann(); }
    this.rund = null; const q = hypot(x - i.x, z - i.z); if (q < 0.06) { i.blick = yaw; if ((ort !== 'partner' && ort !== 'pflege' || this.bereit(ort)) && abs(Math.atan2(sin(yaw - i.yaw), cos(yaw - i.yaw))) < 0.12 || i.heb) { i.yaw = yaw; return dann(); } this.weg = { x, z, yaw, v: 1.5, dann, t: 0, ort }; } else this.weg = { x, z, yaw, v: q > 2.4 ? max(2.6, d.spd, min(3.4, q / 2)) : 1.5, dann, t: 0, ort }; if (this.zwei.da) this.weg.zwei = this.ziel2(A, x, z, yaw);
  }
  // Der zweite Mann steht links vom ersten, an seinem Pfahl, auf seiner Leiter, vor seinem eigenen Partner, schraeg hinter ihm am Bogenstand oder laeuft ihm nach. X, Z: Platz des ersten
  ziel2(A, X, Z, yaw) { const q = this.zwei, P = ORTE, d = trained(q.t, q.s, q.gr); let x = this.pfahl2[0] - 0.75, z = Z; if (A.ort === 'pfahl') { const S = this.standAn(q, A.id); x = this.pfahl2[0] - S.weit; z = this.pfahl2[1]; yaw = PI / 2 - S.dreh; } else if (A.ort === 'partner') x = X - this.armlang - (d.mount ? 1.9 : this.zuStoss ? 1.8 : 1.3); else if (A.ort === 'vorn' || A.ort === 'pflege') x = X - (d.mount ? 3.4 : 2.9); else if (A.ort === 'scheibe') { x = X - 1.5; z = Z - 1.1; yaw = atan2(A.ziel[0] - x, A.ziel[1] - z); } else if (A.ort === 'mauer') x = P.mauer2[0]; return { x, z, yaw }; }
  platzZwei(A) { const q = this.zwei, i = this.ich; if (!q.da) return; this.platz.paar?.(A.ort !== 'scheibe'); if (A.ort === 'rund') return; const w = this.ziel2(A, i.x, i.z, i.yaw); q.x = w.x; q.z = w.z; q.yaw = q.blick = w.yaw; q.heb = q.vor = 0; }
  // Lage aller Figuren aus dem Zeitpunkt der Bewegung
  stell2(z) { const f = (L, F, sonst) => { let a = L[0]; for (const q of L) if (z.t >= q[0]) a = q; if (!a) { F.anim = sonst; F.zt = z.t; return; } F.anim = a[1]; F.zt = z.t - a[0]; }; f(z.A.ich, this.ich, 'guard'); if (z.A.zwei) f(z.A.zwei.ich, this.zwei, 'guard'); if (z.A.ort === 'partner') { f(z.A.er, this.er, 'guard'); if (z.A.zwei) f(z.A.zwei.er, this.er2, 'guard'); } for (const q of [this.ich, this.zwei]) { q.heb = z.A.heb ? z.A.heb(z.t) : 0; q.vor = z.A.vor ? z.A.vor(z.t) : 0; } }
  uebung(dt) {
    const i = this.ich, w = this.weg; if (w) { // unterwegs zum Platz der Bewegung
      w.t += dt; const zwei = this.zwei.da && w.zwei, L = zwei ? [i, this.zwei] : [i]; for (const f of L) { f.vor = 0; f.heb = max(0, f.heb - dt * 2.4); } if (i.heb > 0) { for (const f of L) { if (f.anim !== 'climb') f.spiel('climb'); f.zt += dt; } return; }
      const rest = hypot(w.x - i.x, w.z - i.z), da = this.lauf(i, w, w.v, dt); let da2 = true; if (zwei) { const q = this.zwei, r = hypot(zwei.x - q.x, zwei.z - q.z); da2 = this.lauf(q, zwei, rest > 0.3 ? min(r / rest * w.v, w.v * 1.8) : max(w.v, 2.6), dt); } // beide kommen etwa zugleich an
      if (da && da2 || w.t > 6) { if (abs(atan2(sin(w.yaw - i.yaw), cos(w.yaw - i.yaw))) < 0.1 && (w.ort !== 'partner' && w.ort !== 'pflege' || this.bereit(w.ort)) || w.t > 6) { i.x = w.x; i.z = w.z; i.yaw = w.yaw; this.weg = null; w.dann(); } }
    } else if (this.zug) {
      const z = this.zug, A = z.A; if (this.rund) { const r = this.rund, rx = 3.9, rz = 2.1, v = A.lauf || 1.4, u = hypot(rx * cos(r.a), rz * sin(r.a)) || 1; r.a += v * dt / u; const x = ORTE.rund[0] + sin(r.a) * rx, zz = ORTE.rund[1] + cos(r.a) * rz, dx = x - i.x, dz = zz - i.z, q = hypot(dx, dz), s = min(q, v * dt * 1.6); if (q > 1e-4) { i.x += dx / q * s; i.z += dz / q * s; if (q > 0.002) i.blick = atan2(dx, dz); } if (i.anim !== A.anim) i.spiel(A.anim); i.zt += dt; z.t = i.zt % z.dur; if (A.zwei) { /* laeuft voraus: Er steht links, und nach links geht es los, so kreuzt er weder Mann noch Pfahl */ const q = this.zwei, a = r.a + (UNITS[q.t].mount ? 1.1 : 0.6), B = A.zwei, dx = ORTE.rund[0] + sin(a) * rx - q.x, dz = ORTE.rund[1] + cos(a) * rz - q.z, l = hypot(dx, dz), s = min(l, v * dt * 1.6); if (l > 1e-4) { q.x += dx / l * s; q.z += dz / l * s; if (l > 0.002) q.blick = atan2(dx, dz); } if (q.anim !== B.anim) q.spiel(B.anim); q.zt += dt; } }
      else { z.t += dt; while (z.k < A.tu.length && z.t >= A.tu[z.k][0]) A.tu[z.k++][1](); if (z.t >= z.dur) { if (A.schleife) { z.t %= z.dur; z.k = 0; i.zt += dt; } else if (this.wieder) { z.t = 0; z.k = 0; this.pause = 0; } else { this.zug = null; this.letzter = z; for (const f of [i, this.zwei]) { f.spiel(A.ort === 'frei' ? 'idle' : 'guard'); if (z.id === 'klettern') f.heb = 0; } this.melde('fertig', z); } } if (this.zug) { if (A.schleife) { for (const [f, B] of [[i, A], [this.zwei, A.zwei]]) if (B) { if (f.anim !== B.anim) f.spiel(B.anim); f.zt += dt; } } else this.stell2(z); } }
      this.melde('zeit', z);
    } else i.zt += dt; if (this.zwei.da && !this.zug && !w) this.zwei.zt += dt;
    // die Partner treten heran, wenn sie gebraucht werden
    const ort = w ? w.ort : this.zug?.A.ort, brauch = ort === 'partner' || ort === 'pflege'; [[i, this.er], [this.zwei, this.er2]].forEach(([f, e], n) => {
      if (!e.da) return; const p = w ? (n ? w.zwei || f : w) : f, P = brauch && this.beiMann({ x: p.x, z: p.z, s: f.s }, ort), [X, Z] = brauch ? [P.x, P.z] : this.warte(n), q = hypot(X - e.x, Z - e.z); if (this.liege(e, ort === 'pflege' ? this.lager(f) : '', q < 0.05, dt)) { e.blick = PI / 2; return; } if (this.zug?.A.ort !== 'partner' || q > 0.4) { if (q > 0.03) { const eilt = q > 0.8, s = min(q, (eilt ? kl(q / 1.4, 3.4, 4.4) : 1.5) * dt), a = eilt ? 'run' : 'walk'; e.x += (X - e.x) / q * s; e.z += (Z - e.z) / q * s; if (e.anim !== a) e.spiel(a); e.zt += dt; this.tritt(e, 0.6); } else { if (e.anim !== 'idle' && !brauch) e.spiel('idle'); e.zt += dt; } } e.blick = q > 0.8 ? atan2(X - e.x, Z - e.z) : brauch ? P.yaw : atan2(f.x - e.x, f.z - e.z);
    }); if (!w || w.t > 0.1) { this.tritt(i); if (this.zwei.da) this.tritt(this.zwei, 0.8); }
    for (const f of [i, this.er, this.zwei, this.er2]) f.yaw = dreh(f.yaw, f.blick, min(1, dt * 9));
  }
  // Der Verwundete legt sich hin oder kauert sich nieder (will = Haltung, da = steht am Platz) und steht wieder auf, sobald er nicht mehr gebraucht wird. true, solange er am Boden ist
  liege(e, will, da, dt) {
    if (e.anim === 'fall') { if (e.auf || !will) { e.auf = true; e.zt -= dt * 1.5; if (e.zt <= 0) { e.auf = false; e.spiel('idle'); } } else if ((e.zt += dt) >= 1.1) { e.x -= LIEGT * sin(e.yaw); e.spiel(will); } return true; }
    if (e.anim === 'sleep' && e.anim !== will) { e.x += LIEGT * sin(e.yaw); e.zt = 1.1; e.anim = 'fall'; e.auf = true; return true; }
    if (e.anim === 'sleep' || e.anim === 'ill') { if (e.anim === will) e.zt += dt; else e.spiel('idle'); return true; }
    if (!will || !da) return false; if (e.anim !== 'idle') e.spiel('idle'); e.zt += dt; if (abs(atan2(sin(PI / 2 - e.yaw), cos(PI / 2 - e.yaw))) < 0.1) { e.auf = false; e.spiel(will === 'sleep' ? 'fall' : will); } return true;
  }
  // Einen Schritt auf den Platz { x, z, yaw } zu. true, sobald f dort steht
  lauf(f, ziel, v, dt) { const dx = ziel.x - f.x, dz = ziel.z - f.z, q = hypot(dx, dz), s = v * dt; f.zt += dt; if (q > s && q > 0.02) { const a = UNITS[f.t].mount ? (v > 2.4 ? 'ride' : 'walk') : v > 2.4 ? 'run' : 'walk'; f.x += dx / q * s; f.z += dz / q * s; f.blick = atan2(dx, dz); if (f.anim !== a) f.spiel(a); return false; } f.x = ziel.x; f.z = ziel.z; f.blick = ziel.yaw; if (f.anim !== 'guard' && f.anim !== 'idle') f.spiel('guard'); return true; }

  // ---------- Schaukampf: echte Simulation ----------
  // Abstand, Reihen, Auftrag, Leitern und Ende genau wie in js/sim/drill-probe.js: Der Kampf, den man sieht, und die hundert gerechneten sollen dasselbe Urteil faellen. Wer hier etwas aendert, misst nach
  // STURM: Mauerstueck zwischen Eckturm und Tor. Fuer den Sturm ist es zwei Reihen tief und gehoert den Verteidigern, damit Blau nicht auf die eigene Mauer Ruecksicht nimmt
  stell({ a, b, ort = 'boden' }) { this.setzArt('kampf'); this.auf = { a: { s: 0, gr: 0, n: 1, ...a }, b: { s: 0, gr: 0, n: 1, ...b }, ort }; this.reihe(); return this.lage; }
  reihe() {
    const w = this.world, m = this.auf.ort === 'mauer', O = ORTE.kampf[m ? 'mauer' : 'boden'], { mitte: M } = ORTE; for (const u of w.units) if (u.mil) u.rm = 1; w.units = w.units.filter(u => { if (u.rm) w.uid.delete(u.id); return !u.rm; }); w.shots.length = 0; w.ladders.length = 0; w.fires.length = 0; for (const b of w.blds) if (b.gate) { b.gate.m = m ? 2 : 0; b.gate.cap = -1; b.gate.open = m ? 0 : 1; b.hp = b.mhp; } this.wehr(m); w.nav.reset(); w.gridBuild(); w.nav.touch(); w.nav.update(); this.ereignisse(); this.platz.dead.length = 0; this.platz.fx.clear?.(); this.gruppen = { a: [], b: [] }; this.friede(true);
    for (const [seite, pl] of [['a', 0], ['b', 1]]) { const q = this.auf[seite], n = max(1, q.n | 0), up = m && pl === 1, yaw = O[seite].yaw, c = up ? max(3, ceil(n / 2)) : ceil(sqrt(n * 2.2)); for (let i = 0; i < n; i++) { const r = (i / c) | 0, k = i % c - (min(c, n - r * c) - 1) / 2, x = up ? STURM.x + k * min(0.95, 12.2 / c) : m ? STURM.x + k * 0.9 : M[0] + (pl ? 12 + r * 0.9 : -12 - r * 0.9), z = up ? STURM.z + 0.55 - (r & 1) : m ? STURM.z + 13 - (((n - 1) / c | 0) - r) * 0.9 : M[1] + k * 0.9, u = w.addSoldier(q.t, pl, x, z, { exact: true }); u.yaw = yaw; u.sc = q.s; u.gr = q.gr; u.xp = GRADES[q.gr].xp; u.sT = -999; u.st = 'hold'; u.hx = u.x; u.hz = u.z; if (up) { u.up = 1; u.y = w.nav.deck[w.idx(u.x, u.z)]; u.oy = u.y; u.hu = 1; } this.gruppen[seite].push(u); } }
    this.acc = 0; this.alpha = 0; this.laeuft = false; this.schluss = 0; this.traf = null; this.leit = null; this.t0 = w.t; this.lage = this.stand(); this.melde('stand', this.lage);
  }
  friede(ja) { const P = this.world.pl; P[1].team = ja ? P[0].team : 1; } // vor der Glocke und nach dem letzten Hieb schiesst keiner
  wehr(an) { const w = this.world; if (!an && !this.breit) return; for (let x = STURM.x0; x <= STURM.x1; x++) for (const z of [STURM.z, STURM.z - 1]) { const i = z * w.N + x; if (w.wk[i] < 2) w.setWall(0, 'wall', x, z); w.whp[i] = w.wallHp(i); w.wown[i] = an ? 1 : 0; } this.breit = true; }
  los() {
    if (this.art !== 'kampf' || !this.gruppen || this.laeuft) return; const w = this.world, m = this.auf.ort === 'mauer', { mitte: M } = ORTE; this.friede(false); this.laeuft = true; this.t0 = this.ruhe = w.t; this.schluss = 0; this.vorbei = false; this.traf = { a: 0, b: 0 }; for (const q of ['a', 'b']) for (const u of this.gruppen[q]) { u._h = u.hp; u.st = m && q === 'b' ? 'defend' : 'attack'; } if (this.tempo === 0) this.tempo = this.soll;
    if (m) this.sturm(); else for (const [q, pl] of [['a', 0], ['b', 1]]) w.cmd({ t: 'order', pl, ids: this.gruppen[q].map(u => u.id), o: 'amove', x: M[0] + (pl ? -14 : 14), z: M[1] }); this.ton('glocke', { x: MITTE.x, z: MITTE.z }); this.melde('los', this.lage);
  }
  sturm() { // der Haufen rueckt bis unter die Mauer, stellt die Leitern und steigt hinauf. Was umgestossen wird, steht genau einmal wieder auf
    const w = this.world, A = this.gruppen.a, d = UNITS[this.auf.a.t], Z = STURM.z, go = (o, z, up) => w.cmd({ t: 'order', pl: 0, ids: A.map(u => u.id), o, x: STURM.x, z, ...(up ? { up } : null) }); if (d.rng) return void go('amove', Z + 8); if (d.climbs) return void go('amove', Z - 8); go('move', Z + 5);
    const n = leitern(A.length), X = Array.from({ length: n }, (_, i) => Math.round(STURM.x - 0.5 + (i - (n - 1) / 2) * min(2, 12 / (n - 1)))), noch = X.map(() => 2), frei = X.map(() => 0), t0 = w.t; let da = 0;
    this.leit = () => {
      const t = w.t - t0; if (!da) { if (t < 160 && A.some(u => u.hp > 0 && u.o)) return; da = 1; } if (t % 5) return; X.forEach((x, i) => { if (!noch[i] || t < frei[i] || w.ladders.some(l => l.tx === x)) return; if (noch[i] === 1 && !frei[i]) { frei[i] = t + 40; return; } noch[i]--; w.ladders.push({ id: w.nid++, k: 'ladder', x, z: Z + 1, tx: x, tz: Z, up: 0.02, pl: 0, hp: 60 }); w.sfx('ladder', x + 0.5, Z + 1.5); });
      if (da > 0 && w.ladders.some(l => l.up > 0.5)) { da = -1; go('amove', Z + 0.5, 1); } if (!w.ladders.length && !noch.some(Boolean) && !A.some(u => u.hp > 0 && (u.up || u.lk))) this.vorbei = true; // ohne Leitern ist der Sturm vorbei
    };
  }
  noch(leer) { const w = this.world; this.leit = null; if (leer) { if (w && this.gruppen) { for (const u of w.units) if (u.mil) { u.rm = 1; w.uid.delete(u.id); } w.units = w.units.filter(u => !u.rm); w.ladders.length = w.shots.length = w.fires.length = 0; this.wehr(false); w.gridBuild(); this.friede(false); } this.gruppen = null; this.laeuft = false; this.lage = null; return; } if (this.auf) { this.reihe(); } }
  halt() { this.tempo = 0; }
  zaehl() { for (const [q, g] of [['a', 'b'], ['b', 'a']]) for (const u of this.gruppen[q]) { const h = max(0, u.hp); if (h < u._h - 0.01) { this.traf[g]++; this.ruhe = this.world.t; } if (u._h > 0 && h <= 0) this.melde('tot', { seite: q, t: (this.world.t - this.t0) / TPS, u }); u._h = h; } }
  stand() {
    const G = this.gruppen, w = this.world, S = q => { const L = G[q]; let hp = 0, mhp = 0, n = 0, h = 0, p = 0; for (const u of L) { mhp += u.mhp; hp += max(0, u.hp); if (u.hp > 0) n++; h += u.bn; p += u.np; } return { n, n0: L.length, hp, hp0: mhp, hiebe: h, abwehr: p, treffer: this.traf?.[q] || 0, schaden: 0 }; }, a = S('a'), b = S('b'); a.schaden = b.hp0 - b.hp; b.schaden = a.hp0 - a.hp; let s = null; if (this.laeuft || this.schluss) s = !a.n && !b.n ? 'x' : !b.n ? 'a' : !a.n ? 'b' : null; return { t: (w.t - this.t0) / TPS, a, b, sieger: s, ort: this.auf.ort };
  }
  kampf(dt) {
    const w = this.world; this.acc += dt * TPS; let n = 0; while (this.acc >= 1 && n++ < 6) { this.acc--; if (this.gruppen) { w.tick(); if (this.laeuft) { this.leit?.(); this.zaehl(); } } this.ereignisse(); if (this.schluss && this.gruppen) { const L = this.gruppen[this.lage.sieger]; if (L) for (const u of L) if (u.hp > 0 && !u.path && w.t > this.schluss + 6 + u.id % 9) { if (u.anim !== 'cheer' && u.anim !== 'salute') { u.anim = UNITS[u.u].mount || u.id % 3 ? 'salute' : 'cheer'; u.at = w.t; } } } } if (this.acc > 1) this.acc = 1; this.alpha = min(1, this.acc);
    if (this.gruppen && this.laeuft) { this.lage = this.stand(); this.melde('stand', this.lage); const m = this.auf.ort === 'mauer'; if (this.lage.sieger || this.vorbei || w.t - this.t0 >= TAKTE[m ? 'mauer' : 'boden'] || w.t - this.ruhe > PATT) { if (!this.lage.sieger) this.lage.sieger = m ? 'b' : 'x'; this.laeuft = false; this.leit = null; this.friede(true); this.schluss = w.t; for (const u of w.units) if (u.mil) { u.o = null; u.oq = []; u.tg = 0; u.st = 'hold'; u.hx = u.x; u.hz = u.z; } this.melde('ende', this.lage); } }
  }
  ereignisse() { const w = this.world, L = w.ev; if (!L.length) return; w.ev = []; for (const e of L) { if (e.k === 'sfx') this.audio?.play?.(e.id, { x: e.x, z: e.z, vol: (e.v ?? 1) * 1.1, rate: this.tempo < 0.9 ? max(0.55, this.tempo + 0.25) : 1 }); else if (e.k !== 'msg' && e.k !== 'say' && e.k !== 'rise') this.platz.event(e, w); } }

  // ---------- Bild fuer Bild ----------
  // Figuren ausserhalb der Simulation: Vorfuehrer, Partner, im Zweikampf beide Fechter
  gaeste() {
    const L = this._L ||= []; L.length = 0; if (this.art === 'kampf') return L; for (const f of [this.ich, this.er, this.zwei, this.er2]) { if (!f.da || f.x < 0) continue; const o = f.o ||= {}, K = UNITS[f.t].kind, vor = f.vor ? 0.62 : 0; o.team = teamRGB(this.world, f.pl); o.carry = null; o.seed = f.seed; o.scale = 1; o.fade = 0; o.id = f.id; o.style = f.s; o.rank = f.gr; f.dx = (f.dx || 0) + (vor - (f.dx || 0)) * 0.2; L.push([K, f.x + sin(f.yaw) * f.dx, this.H(f.x, f.z) + f.heb, f.z + cos(f.yaw) * f.dx, f.yaw, ANIM[f.anim] ?? 0, max(0, f.zt), o]); } return L;
  }
  frame(dt) {
    if (!this.platz) return; const s = dt * this.tempo; this.uhr += s; if (this.termine?.length) { const T = this.termine.filter(q => q.t <= this.uhr); if (T.length) { this.termine = this.termine.filter(q => q.t > this.uhr); for (const q of T) q.f(); } }
    if (this.art === 'uebung') { this.uebung(this.weg && this.tempo ? max(s, dt) : s); // der Weg zum Platz laeuft auch in der Zeitlupe in vollem Tempo
      this.welt2(s); } else if (this.art === 'kampf') this.kampf(s); else if (this.duell) { this.duell.frame(s, dt); this.welt2(s); }
    const P = this.platz; P.rig.echt = dt; P.rig.feld(this.frei); P.frame(s, this); const v = P.rig.view; this.audio = this.game.audio; this.audio?.listener?.(v.x, v.z, max(9, v.dist * 1.6), v.yaw); this.audio?.update?.(dt); this.melde('bild', dt);
  }
  welt2(s) { this.acc += s * TPS; let n = 0; while (this.acc >= 1 && n++ < 4) { this.acc--; this.world.tick(); this.ereignisse(); } if (this.acc > 1) this.acc = 1; this.alpha = min(1, this.acc); } // Wetter, Feuer und Zuschauer leben weiter

  // ---------- Kamera ----------
  // Zu zweit: Mitte und Abstand, damit beide Maenner samt Pfaehlen ins freie Feld neben dem Blatt passen
  zuZweitBild(k = 1) {
    const i = this.ich, q = this.zwei, m = UNITS[i.t].mount ? 1.7 : 1, ort = this.zug?.A.ort ?? this.weg?.ort ?? this.letzter?.A.ort, pfahl = ort === 'pfahl', b = 0.6 * m + (this.rund ? (this.zug?.A.lauf || 0) / 8 : 0), l = min(i.x, q.x) - b - (ort === 'partner' ? this.armlang : ort === 'pflege' ? 1.2 : 0), r = max(i.x, q.x, pfahl ? ORTE.pfahl[0] : 0) + (pfahl ? 0.45 : ort === 'scheibe' ? 1.1 : b), c = this.platz.rig, F = this.frei, frei = F ? max(0.4, 1 - (F.l + F.r) / innerWidth) : 1;
    return { x: (l + r) / 2, z: (i.z + q.z) / 2, dist: kl(max(r - l, ort === 'rund' ? abs(i.z - q.z) * 1.5 + 2.2 * m : 0) * 1.06 / (2 * Math.tan(c.t.fov * PI / 360) * c.camera.aspect * frei) * k, 3.4 * m, ort === 'rund' ? 56.8 - (i.z + q.z) / 2 : 16) }; // auf der Bahn hoechstens bis vor den Turm im Sueden des Hofs, sonst steigt die Kamera ueber ihn
  }
  // Ausschnitt fuer eine Figur allein: dx = Bildmitte neben dem Mann, weit = Faktor auf den Abstand. Lange Waffen brauchen mehr Platz
  rahme(dx, weit) { const c = this.platz.rig, k = weit / (this.weit || 1); this.dx = dx; this.weit = weit; if (k !== 1 && !this.zwei.da && this.blick !== 'platz') { c.t.dist *= k; if (c.fahrt) c.fahrt.b.dist *= k; } }
  // An der Mauer schaut die Kamera schraeg an der Wand entlang und steht weiter weg, sonst fuellt der Stein das Bild
  kamera(wie, secs = 0.8) {
    const r = this.platz?.rig, i = this.ich, m = UNITS[i.t].mount ? 1.45 : 1; if (!r) return; this.blick = wie; r.follow(null); const M = ORTE.mitte, wand = this.anMauer, folge = (y, o) => { const P = () => ({ x: this.ich.x + (this.dx ?? 0.22), z: this.ich.z, y: (y + this.ich.heb) * m }), b = P(); r.goto(b.x, b.z, { y: b.y, secs, ...o, dist: o.dist * (this.weit || 1) }); r.follow(P); };
    if (this.zwei.da && this.paar && wie !== 'platz' && wie !== 'verfolgen') { const k = wie === 'halb' ? 1.3 : 1, P = () => ({ ...this.zuZweitBild(k), y: (0.52 + this.ich.heb) * m }), b = P(); r.goto(b.x, b.z, { y: b.y, dist: b.dist, yaw: PI - (wand ? 0.6 : wie === 'seite' ? 0 : wie === 'halb' ? 0.35 : 0.2), pitch: wie === 'halb' ? 0.24 : wie === 'seite' ? 0.1 : 0.13, fov: 34, secs }); r.follow(P); }
    else if (wie === 'nah') folge(0.52, { dist: (wand ? 4.4 : 3.1) * m, yaw: PI - (wand ? 0.95 : 0.42), pitch: 0.13, fov: 34 });
    else if (wie === 'halb') folge(0.5, { dist: (wand ? 6.8 : 5.6) * m, yaw: PI - (wand ? 0.8 : 0.5), pitch: 0.24, fov: 34 });
    else if (wie === 'seite') folge(0.5, { dist: 4.4 * m, yaw: PI - (wand ? 1.2 : 0), pitch: 0.1, fov: 32 });
    else if (wie === 'verfolgen') { r.follow(() => { const L = this.world.units.filter(u => u.mil && u.hp > 0); if (!L.length) return null; let x = 0, z = 0, n = 0; for (const u of L) { const k = u.tg ? 3 : 1; x += u.x * k; z += u.z * k; n += k; } x /= n; z /= n; let R = 1.2; for (const u of L) R = max(R, hypot(u.x - x, u.z - z)); return { x, z, y: 0.5, dist: kl(R * 1.7 + 2.6, 3.4, 26) }; }); r.goto(r.t.x, r.t.z, { pitch: 0.3, yaw: PI - 0.35, secs: 0 }); }
    else r.goto(M[0] - (wand ? 3.6 : 0), M[1] - (wand ? 1 : 0), { y: 0.4, dist: 19, yaw: PI - 0.38, pitch: 0.44, fov: 34, secs }); this.melde('kamera', wie);
  }
  // Schritte auf den Dielen: Bei allen Gangarten setzt der eine Fuss kurz nach Beginn auf, der andere eine halbe Runde spaeter, beim Ross vier Hufe
  tritt(f, vol = 1) {
    const ross = UNITS[f.t].mount, a = f.anim; if (!(this.tempo > 0) || !(a === 'walk' || a === 'run' || a === 'climb' || a === 'ride' || a === 'charge')) { f.auf = -1; return; }
    const n = ross ? 4 : 2, k = Math.floor((f.zt / this.info(f, a).dur - 0.03) * n); if (k !== f.auf && f.auf !== undefined) { const laut = ross ? 1.3 : a === 'walk' ? 0.75 : a === 'climb' ? 0.55 : 1; this.klang?.spiel('schritt', { x: f.x, z: f.z, tempo: this.tempo, vol: laut * vol, rate: ross ? 0.8 : a === 'climb' ? 1.25 : 1 }); } f.auf = k;
  }
  // Klang am Ort von o. von: wer schlaegt, wenn o der Getroffene ist, dann klingt es nach Waffe und Ruestung
  ton(id, o, von = o) { if (this.klang) return this.klang.spiel(id, { x: o.x, z: o.z, t: von.t, s: von.s, gegen: von === o ? undefined : o.t, tempo: this.tempo }); const N = { schwung: ['throw', 0.3], holz: ['chop', 0.7], abwehr: ['clash', 0.8], fleisch: ['hit', 0.6], bogen: ['bow', 0.8], armbrust: ['xbow', 0.8], wurf: ['throw', 0.7], stroh: ['arrow_hit', 0.6], brand: ['fire_hit', 0.8], sturz: ['smash', 0.4], glocke: ['bell_small', 0.6], gruss: ['select', 0.3] }[id]; if (N) this.audio?.play?.(N[0], { x: o.x, z: o.z, vol: N[1], rate: this.tempo < 0.9 ? max(0.55, this.tempo + 0.25) : 1 }); }
}
