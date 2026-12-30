// Verbindet Welt und Ton: Hörpunkt, Umgebungsgeräusche und die Stimmung der Musik. Der Ton selbst entsteht in js/audio/audio.js.
import { TER } from './data/terrain.js';
import { UNITS } from './data/units.js';
import * as BAL from './data/balance.js';
import { Stimme } from './stimme.js';
import { hatAnlass } from './data/rufe.js';
import { Bildklang } from './audio/bildklang.js';
import { bauton } from './render/construction-gewerke.js';
import { animInfo } from './render/figures.js';
const { min, max, hypot } = Math, kl = (v, a = 0, b = 1) => min(b, max(a, v));
const ALARM = { attack: 'horn_warn', schonEnde: 'horn_warn', wave: 'horn_warn', banditRaid: 'horn_warn', fire: 'bell_alarm', gateLost: 'bell_alarm', torBruch: 'bell_alarm' }, TIER = { dairy: 'cow', sheep: 'sheep', piggery: 'pig', stable: 'horse', pond: 'goose', kennel: 'dog' };
// Wie viel jedes Kampfgeräusch zur Hitze des Gefechts beiträgt. Daran, nicht an der bloßen Nähe von Truppen, richtet sich die Musik
const HITZE = { clash: 1, sword_a: 1, sword_b: 1, shield: 1, hit: 0.8, smash: 1, arrow_hit: 0.5, arrow_stone: 0.4, bow: 0.4, xbow: 0.5, throw: 0.4, die_m: 1.2, die_f: 1, stone_hit: 4, fire_hit: 2.5, stone_fall: 3, collapse: 8, raze: 3, gate_break: 9, ram: 4, catapult: 2.5, mangonel: 2, trebuchet: 3, ballista: 1.5, oil: 4, explosion: 9, ladder: 1.5, ladder_hit: 2, bridge: 5, mail: 1 };
const ZURUF = { vor: 'attack', sturm: 'attack', abloesen: 'attack', stell: 'move', zurueck: 'zurueck', halten: 'stop' }; // Befehle an ganze Fähnlein (t: 'verband') und der Zuruf dazu
const ANGRIFF = new Set(['att', 'amove', 'ladder', 'dock', 'tunnel']); // Befehlsarten aus orderUnits() in js/sim/army.js, auf die ein Kampfruf passt

export class Klang {
  constructor(game, stage, audio, menu) {
    this.game = game; this.stage = stage; this.a = audio; this.menu = menu; this.t = 0; this.an = false; this.kampf = 0; this.hitze = 0; this.schlacht = false; this.amb = { birds: 0, wind: 0.2, water: 0, crowd: 0, night: 0, rain: 0, winter: 0, battle: 0, storm: 0 }; this.ruf = ''; this.nah = new Bildklang((id, o) => this.an && audio.play?.(id, o), animInfo); this.nah.bau = (u, T) => bauton(stage?.mem?.get(u.id), T); game.klang = this; this.stimme = game.stimme = new Stimme(game); this.alarmT = {}; this.viehT = 4; if (!audio) return;
    // Die Mac-App darf sofort klingen, dort spielt die Titelweise schon beim Laden. Browser erlauben Ton meist erst nach einer Eingabe, dann klappt es beim ersten Klick. Ohne Fokus (Prüfläufe hinter allen Fenstern) bleibt es still
    const WECKER = ['pointerdown', 'keydown', 'focus'], auf = async e => {
      const eingabe = e && e.type !== 'focus'; if (!eingabe && (document.hidden || !document.hasFocus())) return;
      if (this.an) { if (eingabe) audio.ctx?.resume().catch(() => { }); return; } // der stille Versuch läuft noch: Diese Eingabe gibt ihn frei
      this.an = true; try { await audio.start(); game.audio = audio; for (const b in game.settings.vol) audio.volume?.(b, game.settings.vol[b]); } catch (f) { this.an = false; if (eingabe) console.warn('Ton:', f.message); return; } for (const k of WECKER) removeEventListener(k, auf, true);
    };
    for (const k of WECKER) addEventListener(k, auf, true); auf();
    // Zurufe: Angeklickte Truppen melden sich, bei einem Befehl antwortet die erste. Stille Teilbefehle (quiet) kommen hier nicht an
    const ruf = (u, m) => this.stimme.ruf(u.kind, m, u) || audio.voice?.(u.kind, m === 'stop' || m === 'zurueck' ? 'move' : m); game.on('pick', u => this.an && ruf(u, 'pick')); game.on('cmd', c => { if (!this.an) return; if (c.t === 'verband' && ZURUF[c.o]) { const id = [c.vb].flat()[0], V = game.world?.vb.find(v => v.id === id), u = V && V.pl === game.me ? game.world.unit(V.ids[0]) : null; if (u?.mil) ruf(u, ZURUF[c.o] === 'stop' && !hatAnlass(u.kind, 'stop') ? 'move' : ZURUF[c.o]); return; } if (c.t !== 'order') return; const u = c.ids?.length ? game.world?.unit(c.ids[0]) : null; if (u?.mil && u.pl === game.me) ruf(u, ANGRIFF.has(c.o) ? 'attack' : c.o === 'stop' && hatAnlass(u.kind, 'stop') ? 'stop' : 'move'); });
    game.on('msg', m => { if (game.szene) return; if (this.an) this.stimme.alarm(m.id, m.x, m.z); const h = ALARM[m.id], t = performance.now(); if (h && this.an && t - (this.alarmT[h] ?? -1e9) > 20000 && !(h === 'horn_warn' && this.regie()?.akt.n > 0)) { this.alarmT[h] = t; audio.play?.(h, { vol: 0.8 }); } if (m.lvl >= 3 || ['attack', 'gateLost', 'wallFell'].includes(m.id)) this.kampf = max(this.kampf, 0.6); }); game.on('say', () => this.an && !game.szene && audio.play?.('letter', { vol: 0.6 })); game.on('end', e => { this.ende = e.draw ? null : e.win ? 'victory' : 'defeat'; this.endeT = this.ende ? 14 : 0; });
  }
  // Ereignisse der Welt, bevor sie beim Tonwerk ankommen (js/game.js). true = hier erledigt
  sfx(e, w) { const h = HITZE[e.id]; if (h && e.x !== undefined) { const v = this.stage.rig?.view; this.hitze += h * (v && hypot(e.x - v.x, e.z - v.z) < 40 ? 1 : 0.45); } return !!this.an && this.nah.sfx(e, w, w.t + this.game.alpha); }
  event(e, w) { if (this.an) this.nah.event(e, w, w.t + this.game.alpha, this.stage.rig?.view); }
  // g: wer gerade auf der Bühne steht. Eine Zwischenszene (js/szene/spieler.js) bringt mit, was zu hören ist: umwelt = Regler der Umgebung, musik = [Stimmung, Stärke] oder null. Vieh, Volk und Lage schweigen dann
  update(dt, g = this.game) {
    const a = this.a; if (!a || !this.an) return; const S = this.stage, w = S.world, v = S.rig?.view, E = g.umwelt; if (!w || !v) { this.stimmung('menu', 0.5); return; } a.listener?.(v.x, v.z, v.dist, v.yaw); a.update?.(dt); const T = w.t + g.alpha; if (g.world) { const sp = g.paused ? 0 : BAL.SPEEDS[g.speed]; this.nah.bild(w, v, T, sp, min(1.2, (a.ctx?.outputLatency || a.ctx?.baseLatency || 0.02) * 10 * sp)); } this.t -= dt; if (this.t > 0) return; this.t = 0.5; if (g.world) this.nah.takt(w, v, T);
    // Umgebung aus einer Stichprobe rund um den Blickpunkt
    const N = w.N, h = S.hour, tag = kl((h - 5) / 2) * kl((20.5 - h) / 2), wt = w.time().season === 3 ? 1 : 0, x = w.flags.wx || { k: 'clear', a: 0 }, regen = x.k === 'rain' || x.k === 'storm' ? x.a : 0, nah = kl(1.25 - v.dist / 75); let wasser = 0, wald = 0, leute = 0, streit = 0, fern = 0, n = 0;
    for (let i = 0; i < 40; i++) { const r = 4 + (i % 5) * v.dist * 0.09, q = i * 2.399, X = v.x + Math.cos(q) * r | 0, Z = v.z + Math.sin(q) * r | 0; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; n++; const k = Z * N + X; if (w.map.ter[k] === TER.DEEP || w.map.ter[k] === TER.SHALLOW) wasser++; if (w.treeAt?.[k] >= 0) wald++; }
    const R = max(14, v.dist * 0.55); for (const u of w.units) { const q = hypot(u.x - v.x, u.z - v.z); if (q > R) { if (u.mil && u.tg && q < R + 60 && w.t - (u.ht || -99) < 60) fern++; continue; } if (u.mil) { if (u.tg && w.t - (u.ht || -99) < 60) streit++; } else if (u.u === 'civ') leute++; }
    if (this.hw !== w) { this.hw = w; this.hitze = 0; } this.kampf = max(this.kampf * 0.95, kl(this.hitze / 26)); this.hitze *= 0.9; const A = this.amb, z = { birds: tag * (1 - wt) * (1 - regen) * (0.35 + 0.65 * kl(wald / max(1, n) * 5)), wind: kl(0.18 + v.dist / 160 + (x.k === 'storm' ? 0.5 : 0) + wt * 0.15), water: kl(wasser / max(1, n) * 3.2) * (0.35 + 0.65 * nah), crowd: kl(leute / 26) * nah * (0.25 + 0.75 * tag), night: (1 - tag) * (1 - wt), rain: regen, winter: wt, battle: kl((streit * 0.8 + fern * 0.6 - 3) / 34), storm: x.k === 'storm' ? kl(x.a * 1.1 - 0.2) : 0 }; for (const k in z) A[k] += ((E?.[k] ?? z[k]) - A[k]) * (E ? 0.6 : 0.4); a.ambience?.(A); a.welt?.(w, v); if (E) { if (g.musik) this.stimmung(...g.musik); return; } this.stimme.volk(w, v, 0.5, this.kampf);
    // Vieh in Sicht meldet sich ab und zu, Pferd und Kuh an ihrem Hof
    if (!g.paused && g.speed > 0 && (this.viehT -= 0.5) <= 0) { this.viehT = 3 + Math.random() * 7; const V = w.blds.filter(b => TIER[b.t] && b.prog >= 1 && (b.t !== 'stable' || b.horses > 0) && (!b.an || b.an.length) && hypot(b.cx - v.x, b.cz - v.z) < R); if (V.length) { const b = V[Math.random() * V.length | 0]; a.play?.(TIER[b.t], { x: b.cx, z: b.cz, vol: 0.5 }); } }
    if (this.endeT > 0) { this.endeT -= 0.5; this.stimmung(this.ende, 1); return; } if (!g.world) { this.stimmung('menu', 0.6); return; }
    if (this.aufW !== w) { this.aufW = w; this.auf = new Set((g.p?.quests || []).map(q => q.id)); } for (const q of g.p?.quests || []) if (!this.auf.has(q.id)) { this.auf.add(q.id); a.play?.('quest', { vol: 0.7 }); }
    const p = g.p, feind = w.units.some(u => u.mil && w.foe(g.me, u.pl) && u.pl >= 0 && p && hypot(u.x - p.sx, u.z - p.sz) < 34 && (UNITS[u.u]?.dmg || 0) > 0); this.schlacht = this.kampf > (this.schlacht ? 0.16 : 0.34); const sturm = g.setup?.kind === 'sturm' && w.units.some(u => u.mil && u.pl >= 0 && w.foe(g.me, u.pl)); const m = this.regie()?.musik(); if (m) this.stimmung(...m); else if (this.schlacht) this.stimmung('battle', kl(0.35 + this.kampf * 0.7)); else if (feind || sturm || this.kampf > 0.12) this.stimmung('tense', 0.6 + 0.4 * this.kampf); else this.stimmung(tag < 0.3 && w.opt?.musik !== 'intrigue' ? 'night' : wt ? 'winter' : (w.opt?.musik || 'peace'), 0.6);
  }
  regie() { return this.stage.sturm?.baustein?.('sturm-regie') || null; }
  // Musik wegnehmen und wiederbringen, in sek Sekunden. Eigener Regler gleich hinter den Spielleuten: Absenken und Reden kommen sich damit nicht in die Quere. neu = lieber gleich ein Stück beginnen als eine Pause abwarten
  musikPegel(v, sek = 1, neu = false) { const m = this.a?.musik, t = this.a?.ctx?.currentTime, G = m?.aus?.gain; if (!G || t === undefined) return; G.cancelScheduledValues(t); G.setTargetAtTime(v, t, sek / 3.2); if (m.mitAlt) m._zweig(t, v, sek); if (neu && !m.P?.some(p => p.ende > t + 8)) m.naechst = t; }
  stimmung(n, i) { const k = n + ':' + Math.round(i * 5); if (k === this.ruf) return; this.ruf = k; this.a.mood?.(n, i); }
}
