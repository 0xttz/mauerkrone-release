// Regie der Belagerung: erkennt die Akte und setzt die Signale. Zeigt selbst nichts, taktet nur: Warnhorn vom Turm, Trommeln aus dem Heer, Sturmhorn, die Stille vor dem Geschrei, Glocken, Schlachtlärm, Einstürze zum Aufschlag statt zum Bruch, Musik.
// Andere lesen mit: regie.akt = { n 0..7, seite 'v'|'a', seit (Sekunden), gegner }, regie.jubel = [{ x, z, pl, bis, weit? }] (bis in Weltticks, weit = Umkreis in Kacheln), regie.lage = letzte lage().
// Akte wie in docs/BELAGERUNG.md: 1 Sichtung, 2 Lager, 3 Beschuss, 4 Sturm, 5 Einbruch, 6 Entscheidung, 7 Ausgang. Ohne three.js, deshalb in Node prüfbar: tests/regie.mjs
import { lage } from '../sim/bresche.js';
import { UNITS } from '../data/units.js';
import { BLD } from '../data/buildings.js';

const { sqrt, min, max, hypot, random } = Math;
export const aufschlag = h => 0.3 + 0.48 * sqrt(max(0.4, h)); // Sekunden vom Bruch bis zum Aufschlag, gemeinsame Uhr aller Bausteine

// ---------- Akt-Erkennung: aufwärts nach einer Sekunde, abwärts erst nach acht, beim Bruch sofort ----------
export class Akte {
  constructor() { this.n = 0; this.seit = 0; this.auf = 0; this.ab = 0; this.tief = 9; this.hoch = 0; }
  geh(n) { if (n === this.n) return false; this.n = n; this.seit = this.auf = this.ab = 0; this.tief = 9; this.hoch = 0; return true; }
  takt(phase, dt, sofort = false) { // true = Akt gewechselt
    const n = this.n; this.seit += dt; if (sofort && n !== 5 && n !== 6) return this.geh(5); if (n === 7) return phase > 0 && this.seit > 9 ? this.geh(phase) : this.seit > 14 ? this.geh(phase ? 1 : 0) : false;
    if (phase > n) { this.ab = 0; this.hoch = 0; this.auf += dt; this.tief = min(this.tief, phase); return this.auf >= 1 ? this.geh(this.tief) : false; }
    this.auf = 0; this.tief = 9; if (phase === n) { this.ab = 0; this.hoch = 0; return false; } this.ab += dt; this.hoch = max(this.hoch, phase); return this.ab >= (this.hoch === 0 ? 12 : n === 4 && this.hoch === 3 ? 6 : 8) ? this.geh(this.hoch || 7) : false;
  }
}

const TROMMEL = [null, [7.6, 0.34, 1], [5.4, 0.42, 1], [3.9, 0.5, 1], [3.4, 0.62, 1.15], [3, 0.7, 1.3], [3, 0.72, 1.3]]; // Abstand in s, Lautstärke, Tempo: ein Schlagmuster klingt nach 3,9 s aus und wird schneller statt abgeschnitten
const MUSIK = [null, ['tense', 0.5], ['tense', 0.75], ['battle', 0.5], ['battle', 0.8], ['battle', 1], ['battle', 1]], LAERM = ['cheer', 'shield', 'boo', 'grunt_m', 'mace', 'march', 'sword_b'];

export class Modul {
  constructor(c) {
    this.c = c; this.w = c.world; this.game = c.game; this.me = c.me ?? 0; this.A = new Akte(); this.akt = { n: 0, seite: 'v', seit: 0, gegner: -1 }; this.jubel = []; this.lage = null; this.uhr = 0; this.plan = []; this.still = -1; this.letzt = {}; this.sig = []; this.tep = []; this.lageT = 0; this.trommel = 0; this.laerm = 0; this.vorig = ''; this.fall = null; this.momente = 0; this.sofort = false; this.heer = null; this.vm = null; this.krach = -9; this.protokoll = null;
    this.ab = c.game?.on ? [c.game.on('fallen', e => this.gefallen(e))] : [];
  }
  // ---------- Spielen: nichts öfter als dreimal je fünf Sekunden (Signale) oder je Sekunde (Lärm) ----------
  spiel(id, o, art) { const L = art === 'signal' ? this.sig : art === 'laerm' ? this.tep : null, f = art === 'signal' ? 5 : 1; if (L) { while (L.length && L[0] < this.uhr - f) L.shift(); if (L.length > 2) return false; L.push(this.uhr); } this.letzt[id] = this.uhr; this.game?.play?.(id, o); this.protokoll?.push({ t: this.uhr, akt: this.A.n, id, art: art || 'ort' }); return true; }
  spaeter(s, id, o, art) { this.plan.push({ t: this.uhr + s, id, o, art }); }
  fern(x, z) { return this.vm ? hypot(x - this.vm.x, z - this.vm.z) : 0; }

  // ---------- Ereignisse ----------
  event(e, w) {
    switch (e.k) {
      case 'fx': if (e.id === 'collapse') this.fall = { x: e.x, z: e.z, h: e.h || 2.4, holz: !!e.wood, t: w.t }; break;
      case 'mauerfall': this.stuerzt(e.x + 0.5, e.z + 0.5, e.h || 2.6, e.wk === 1, 0.75); if (this.meine(e.pl)) this.einbruch(e.x + 0.5, e.z + 0.5); break;
      case 'baufall': if (this.meine(e.b.pl) && (BLD[e.b.t]?.tower || BLD[e.b.t]?.gate)) this.einbruch(e.b.cx, e.b.cz); break;
      case 'tor': if (e.was === 'bruch') { const b = w.bld(e.b); if (b && this.meine(b.pl)) this.einbruch(e.x, e.z, 1); } break;
      case 'abgewehrt': if (e.pl === this.me && this.A.n) this.ausgang(true); break;
    }
  }
  meine(pl) { return this.A.n > 0 && (this.akt.seite === 'v' ? pl === this.me : pl === this.akt.gegner); } // die Burg, um die es gerade geht
  // Ton der Simulation (aus game.drain). true = hier selbst gespielt oder verschoben
  ton(e) {
    if (e.id === 'collapse' && this.fall && this.fall.t === this.w.t && hypot(this.fall.x - e.x, this.fall.z - e.z) < 3 && this.c.sturm?.baustein('sturm-einsturz')) { this.stuerzt(e.x, e.z, this.fall.h, this.fall.holz, e.v ?? 1); this.game?.play?.('stone_fall', { x: e.x, z: e.z, vol: 0.55 }); return true; }
    if (e.id === 'horn_attack' || e.id === 'horn_warn') { if (this.uhr < this.still || this.uhr - (this.letzt[e.id] ?? -99) < 3) return true; this.letzt[e.id] = this.uhr; this.sig.push(this.uhr); } return false;
  }
  stuerzt(x, z, h, holz, vol) { // der große Schlag kommt, wenn die Masse unten ist
    if (holz || !this.c.sturm?.baustein('sturm-einsturz')) return; const t = this.uhr + aufschlag(h); if (this.krach > t - 0.35) return; this.krach = t; const weit = this.fern(x, z) > 40; this.spaeter(aufschlag(h) + (weit ? 0.25 : 0), 'collapse', { x, z, vol: vol * (weit ? 0.85 : 1), rate: weit ? 0.72 : 1 });
  }
  // Der Moment: erst kracht es, dann ist es einen Atemzug lang still, dann Horn, Geschrei und Glocken
  einbruch(x, z, tor) {
    this.sofort = true; const w = this.w, an = this.akt.seite === 'v' ? this.akt.gegner : this.me; if (this.uhr - (this.letzt.moment ?? -99) < 14 || this.momente > 5) return; this.letzt.moment = this.uhr; this.momente++; this.protokoll?.push({ t: this.uhr, akt: this.A.n, id: 'moment', art: 'moment' }); this.still = this.uhr + 0.75; this.game?.audio?.duck?.(0.12, 0.95); const H = this.heer || { x, z };
    this.spaeter(0.75, 'horn_attack', { x: H.x, z: H.z, vol: 1 }, 'signal'); this.spaeter(0.9, 'cheer', { x, z, vol: 1, rate: 0.85 }, 'signal'); this.jubel.push({ x, z, pl: an, bis: w.t + 38 }); const V = w.pl[this.akt.seite === 'v' ? this.me : this.akt.gegner]; if (V && this.uhr - (this.letzt.bell_church ?? -99) > 24) this.spaeter(1.4, 'bell_church', { x: V.sx, z: V.sz, vol: tor ? 0.85 : 0.7 }, 'signal');
  }
  gefallen(e) { if (!this.A.n) return; const v = this.akt.seite === 'v' ? this.me : this.akt.gegner; if (e.pl === v) this.ausgang(e.pl !== this.me && this.akt.seite === 'a'); }
  // Ausgang: wer gewonnen hat, jubelt dort, wo er steht
  ausgang(sieg) {
    const w = this.w, V = w.pl[this.akt.seite === 'v' ? this.me : this.akt.gegner], pl = this.akt.seite === 'v' ? (sieg ? this.me : this.akt.gegner) : sieg ? this.me : this.akt.gegner; if (!this.A.geh(7)) return; this.akt.n = 7; this.akt.seit = 0; this.akt.sieg = !!sieg; this.plan = this.plan.filter(q => q.id === 'collapse'); if (!V || pl < 0) return;
    this.jubel.push({ x: V.sx, z: V.sz, pl, bis: w.t + 150, weit: 60 }); this.spaeter(0.6, 'cheer', { x: V.sx, z: V.sz, vol: 1 }, 'signal'); this.spaeter(3.4, 'cheer', { x: V.sx, z: V.sz + 6, vol: 0.8, rate: 1.06 }, 'signal'); if (sieg) this.spaeter(1.6, 'fanfare', { vol: 0.6 }, 'signal');
  }
  wechsel(alt) {
    const n = this.A.n, w = this.w, L = this.lage; if ((alt === 0 || alt === 7) && n >= 1 && n < 7) { this.momente = 0; this.trommel = this.uhr + 2.6; if (this.uhr - (this.letzt.warnung ?? -99) > 90) { this.letzt.warnung = this.uhr; const T = this.turm(); if (this.uhr - (this.letzt.horn_warn ?? -99) > 6) this.spaeter(0.2, 'horn_warn', { x: T.x, z: T.z, vol: 1 }, 'signal'); } }
    if (n === 4 && this.uhr - (this.letzt.horn_attack ?? -99) > 40) { const H = this.heer; if (H) this.spaeter(0.1, 'horn_attack', { x: H.x, z: H.z, vol: 0.95 }, 'signal'); } if (n === 7) { const V = w.pl[this.akt.seite === 'v' ? this.me : L?.gegner ?? -1]; if (V?.alive) { this.akt.sieg = this.akt.seite === 'v'; if (this.akt.sieg) { this.jubel.push({ x: V.sx, z: V.sz, pl: this.me, bis: w.t + 110, weit: 60 }); this.spaeter(0.3, 'cheer', { x: V.sx, z: V.sz, vol: 0.9 }, 'signal'); } } }
  }
  turm() { // von dort oben wird gewarnt: der Turm, der dem Feind am nächsten steht
    const w = this.w, v = this.akt.seite === 'v' ? this.me : this.akt.gegner, V = w.pl[v], H = this.heer; let b = null, bs = 1e9; if (V && H) for (const q of w.blds) if (q.pl === v && (BLD[q.t].tower || q.gate)) { const s = hypot(q.cx - H.x, q.cz - H.z); if (s < bs) { bs = s; b = q; } } return b ? { x: b.cx, z: b.cz } : { x: V?.sx ?? 0, z: V?.sz ?? 0 };
  }
  mitte() { // Schwerpunkt der Belagerer vor der umkämpften Burg
    // Horn und Trommeln folgen derselben Schar wie der Sprung auf der Tafel.
    // Im Sturmlauf kann die erste Welle noch jenseits der Meldereichweite stehen.
    if (this.lage?.seite === 'v' && this.lage.phase < 3 && !this.w.flags.lauf) {
      this.heer = this.lage.gegner >= 0 ? this.lage.orte.find(o => o.k === 'heer') || null : null;
      return;
    }
    const w = this.w, v = this.akt.seite === 'v' ? this.me : this.akt.gegner, V = w.pl[v]; if (!V) return; let x = 0, z = 0, n = 0; for (const u of w.units) if (u.mil && u.hp > 0 && u.pl >= 0 && w.foe(u.pl, v) && hypot(u.x - V.sx, u.z - V.sz) < 78) { x += u.x; z += u.z; n++; } this.heer = n ? { x: x / n, z: z / n, n } : null;
  }
  musik() { const n = this.A.n; return n > 0 && n < 7 ? MUSIK[n] : null; } // js/klang.js fragt nach

  // ---------- je Bild ----------
  update(dt, T, view) {
    if (!(dt > 0)) return; const w = this.w, u0 = this.uhr; this.uhr += min(dt, 0.25); this.vm = view || this.vm; this.akt.seit = this.A.seit;
    if (this.plan.length) for (let i = this.plan.length - 1; i >= 0; i--) { const q = this.plan[i]; if (q.t <= this.uhr) { this.plan.splice(i, 1); this.spiel(q.id, q.o, q.art); } }
    this.lageT -= dt; if (this.lageT <= 0 && w.pl[this.me]) { const d = 0.34 - this.lageT; this.lageT = 0.34; const L = this.lage = lage(w, this.me), alt = this.A.n; if (L.phase && (alt !== 7 || L.seite === this.akt.seite || this.A.seit > 9)) { this.akt.seite = L.seite; this.akt.gegner = L.gegner; } /* solange der Ausgang verkündet wird, bleibt die Seite: Sonst wird aus „Abgewehrt“ mitten im Satz „Die Burg gehört uns“ */ if (L.phase || alt) this.mitte(); if (this.A.takt(L.phase, this.erst ? d : 0.34, this.sofort && L.phase > 0)) { this.akt.n = this.A.n; this.akt.seit = 0; this.wechsel(alt); } this.erst = 1; this.sofort = false; if (this.jubel.length) this.jubel = this.jubel.filter(q => q.bis > w.t); }
    const n = this.A.n; if (n < 1 || n > 6 || this.uhr < this.still) return; const Q = TROMMEL[n]; if (this.uhr >= this.trommel && this.heer && this.heer.n > 5) { this.trommel = this.uhr + Q[0]; this.spiel('drums_war', { x: this.heer.x, z: this.heer.z, vol: Q[1], rate: Q[2] }); }
    if (this.uhr >= this.laerm && view) { // Schlachtlärm nach Zahl der Kämpfenden um den Blickpunkt
      let k = 0; for (const u of w.units) if (u.mil && u.tg && u.hp > 0 && w.t - u.at < 30 && !UNITS[u.u].engine && hypot(u.x - view.x, u.z - view.z) < 30) k++; this.laerm = this.uhr + (k < 6 ? 0.6 : k < 20 ? 1.2 : k < 60 ? 0.62 : 0.36); if (k >= 6) { let id; do id = LAERM[(random() * LAERM.length) | 0]; while (id === this.vorig); this.vorig = id; const r = 4 + random() * 14, a = random() * 6.283; this.spiel(id, { x: view.x + Math.cos(a) * r, z: view.z + Math.sin(a) * r, vol: min(0.5, 0.22 + k * 0.004), rate: 0.85 + random() * 0.25 }, 'laerm'); }
    } void u0;
  }
  dispose() { for (const f of this.ab) f?.(); this.ab = []; this.plan = []; }
}
