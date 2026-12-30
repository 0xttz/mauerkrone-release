// Tonwerk des Spiels: Busse, Ortung, Vorrang, Absenken, Begrenzer. Geräusche sind Aufnahmen (aufnahmen.js), ersatzweise errechnet (sfx.js), Musik aus spielleute.js und music.js, Umgebung aus ambience.js.
//   Stimme (Klang) → Bus sfx | voice | amb → Regler → Hauptregler → Begrenzer → Kappe → Lautsprecher;  Musik → Regler → Absenkung → Hauptregler
// start() klingt in der Mac-App sofort, im Browser meist erst nach einer Eingabe (dann wirft es und js/klang.js versucht es beim nächsten Klick wieder). Alles davor (Lautstärken, Stimmung, Umgebung) wird gemerkt.
import { Vorrat, ALIAS, sprecher } from './sfx.js';
import { Aufnahmen } from './aufnahmen.js';
import { Werkbank } from './werker.js';
import { Musik } from './music.js';
import { Spielleute } from './spielleute.js';
import { Umgebung } from './ambience.js';
import { dauerklaenge } from './ortsklang.js';
const { min, max, hypot, sin, cos, exp, sqrt, random } = Math, kl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

const VOREIN = { master: 0.8, music: 0.55, sfx: 0.8, voice: 0.9, amb: 0.7 }, ABGLEICH = { master: 1.9, music: 0.95, sfx: 1.25, voice: 1.25, amb: 1 }; // Abgleich nach Messung: Musik trägt, deckt aber nichts zu
const BUSNAME = { haupt: 'master', main: 'master', musik: 'music', effekte: 'sfx', effects: 'sfx', ui: 'sfx', stimmen: 'voice', voices: 'voice', umgebung: 'amb', ambience: 'amb', ambient: 'amb' };
// Gruppe der Geräusche → Bus, Hörweite (0 = überall gleich laut), Hallanteil, Tonhöhenstreuung, Musik absenken (s), höchstens zugleich
const g = (bus, weit, hall, streu, duck = 0, n = 6) => ({ bus, weit, hall, streu, duck, n });
const GRUPPE = {
  ui: g('sfx', 0, 0, 0.012, 0, 4), geld: g('sfx', 1.5, 0.04, 0.02, 0, 4), melde: g('sfx', 0, 0.12, 0), horn: g('sfx', 0, 0.35, 0, 2.6, 2), donner: g('sfx', 0, 0.25, 0.06, 0, 2), glocke: g('sfx', 2.6, 0.35, 0, 0, 7), spiel: g('sfx', 1.4, 0.25, 0, 0, 2),
  arbeit: g('sfx', 0.85, 0.12, 0.05, 0, 7), schmiede: g('sfx', 1.05, 0.2, 0.02, 0, 3), bau: g('sfx', 1.2, 0.16, 0.04, 0, 5), baum: g('sfx', 1.2, 0.2, 0.05, 0, 2), wasser: g('sfx', 0.9, 0.1, 0.05, 0, 3), tier: g('sfx', 1.05, 0.18, 0.04, 0, 5), vogel: g('amb', 1, 0.3, 0.03, 0, 4), schritt: g('sfx', 0.95, 0.1, 0.05, 0, 4),
  volk: g('voice', 1.3, 0.22, 0.02, 0, 4), stimme: g('voice', 0.95, 0.16, 0.05, 0, 5), antwort: g('voice', 0, 0.05, 0.015, 0, 1), schuss: g('sfx', 0.95, 0.12, 0.05, 0, 7), treffer: g('sfx', 0.9, 0.12, 0.06, 0, 6), nahkampf: g('sfx', 1, 0.16, 0.05, 0, 9),
  geraet: g('sfx', 1.8, 0.24, 0.04, 0, 5), einschlag: g('sfx', 1.9, 0.26, 0.05, 0, 6), einsturz: g('sfx', 2.1, 0.3, 0.04, 1.2, 4), feuer: g('sfx', 1.1, 0.08, 0.04, 0, 5), tor: g('sfx', 1.4, 0.26, 0.03, 0, 3),
}, SONST = g('sfx', 1, 0.12, 0.04);
const EINZELN = new Set(['stimme', 'antwort', 'laugh', 'cough']); // menschliche Laute, die während einer Rede nicht neu einsetzen
const HOECHSTENS = 40, SCHWELLE = -9, VERHAELT = 8, KNIE = 6, ANHEBUNG = 3.53; // Begrenzer in dB; ANHEBUNG hebt der Browser bei genau diesen drei Werten fest an (gemessen: tools/musiktest.mjs werk)
const LAUNE = { pick: 'select', select: 'select', move: 'move', order: 'move', ok: 'move', patrol: 'move', attack: 'attack', amove: 'attack', charge: 'attack', no: 'no', deny: 'no', nein: 'no' };
const GELAEUT = new Set(['bell_church', 'bell_minster']), GESPANN = new Set(['catapult', 'mangonel', 'trebuchet', 'ram', 'belfry', 'mantlet', 'firebolt', 'firecart', 'ballista']), VIEH = { hound: 'dog', dog: 'dog', wolf: 'wolf', horse: 'horse' };

export class AudioEngine {
  constructor({ ctx = null, bank = null, zufall = random, aufnahmen = true } = {}) { // aufnahmen: false spielt nur Errechnetes, zum Vergleichen
    this.ctx = ctx; this.bank = bank; this.zufall = zufall; this.bereit = false; this.vol = { ...VOREIN }; this.hoer = { x: 0, z: 0, d: 46, s: 0, c: 1 }; this.an = []; this.zuletzt = new Map(); this.folge = new Map(); this.schleifen = new Map(); this.stimmung = null; this.umfeld = {}; this.duckBis = 0; this.messe = 60; this.letzt = 0; this.t0 = 0; this.fremd = new Set(); this.V = aufnahmen ? new Aufnahmen(new Vorrat()) : new Vorrat(); this.rede = 0;
  }
  jetzt() { return this.probe ?? this.ctx.currentTime; } // probe: Uhr für Messungen ohne Lautsprecher
  // Nach einer Eingabe rufen. Wirft, wenn der Browser den Ton noch nicht freigibt; dann einfach bei der nächsten Eingabe noch einmal
  async start() {
    if (!this.ctx) { const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) throw new Error('Dieser Browser hat keinen Tonausgang'); try { this.ctx = new AC({ latencyHint: 0.03 }); } catch { this.ctx = new AC(); } const q = this.ctx.createBufferSource(); q.buffer = this.ctx.createBuffer(1, 1, 22050); q.connect(this.ctx.destination); q.start(0); }
    const C = this.ctx, live = !(globalThis.OfflineAudioContext && C instanceof OfflineAudioContext); if (live && C.state !== 'running') { const p = C.resume(); await Promise.race([p.catch(() => { }), new Promise(ok => setTimeout(ok, 900))]); if (C.state !== 'running') throw new Error('wartet auf eine Eingabe'); }
    if (this.bereit) return this; this._baue(live); return this;
  }
  _baue(live) {
    this.live = live; const C = this.ctx, K = (this.bank ||= new Werkbank()), G = v => { const n = C.createGain(); n.gain.value = v; return n; }; this.B = {}; this.haupt = G(this._reg('master')); this.senk = { music: G(1), amb: G(1) }; this.leise = { music: G(1), amb: G(1), sfx: G(1) };
    // Begrenzer: Der Browser hebt hinter dem Kompressor fest an (so will es die Vorschrift), das nehmen wir wieder weg. Danach fängt eine weiche Kappe die letzten Spitzen
    const L = (this.begrenzer = C.createDynamicsCompressor()); L.threshold.value = SCHWELLE; L.ratio.value = VERHAELT; L.knee.value = KNIE; L.attack.value = 0.003; L.release.value = 0.2; this.nach = G(0.5 * 10 ** (-ANHEBUNG / 20)); const S = C.createWaveShaper(), W = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); W[i] = Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.25 * Math.tanh((a - 0.72) / 0.25)); } S.curve = W; try { S.oversample = '2x'; } catch { /* dann ohne */ } this.kappe = S;
    this.haupt.connect(L); L.connect(this.nach); this.nach.connect(S); this.auge = null; this.schalter = G(1); S.connect(this.schalter); this.schalter.connect(C.destination);
    for (const b of ['music', 'sfx', 'voice', 'amb']) { let z = this.B[b] = G(this._reg(b)); for (const s of [this.senk[b], this.leise[b]]) if (s) { z.connect(s); z = s; } z.connect(this.haupt); } if (this.rede) { const n = this.rede; this.rede = n - 1; this.sprechen(true); }
    this.hall = C.createConvolver(); this.hall.normalize = false; const nass = G(1); this.hall.connect(nass); nass.connect(this.B.sfx); K.auftrag({ typ: 'raum', sr: C.sampleRate, o: { sek: 1.15, vor: 0.022, frueh: 12, dumpf: 0.4, hell: 5200, seed: 5 } }).then(R => { const b = C.createBuffer(2, R[0].length, C.sampleRate); R.forEach((d, c) => b.getChannelData(c).set(d)); this.hall.buffer = b; }).catch(() => { });
    const spielmann = ziel => new Musik(C, ziel, K, { zufall: this.zufall }); this.V.rate = C.sampleRate; this.musik = this.V instanceof Aufnahmen ? new Spielleute(C, this.B.music, this.V, spielmann, { zufall: this.zufall }) : spielmann(this.B.music); this.umgebung = new Umgebung(C, this.B.amb, K, { zufall: this.zufall, holen: id => this.V.hol(id), aufnahme: n => this.V.umgebung?.(n) || Promise.resolve(null), ruf: (id, o) => this.play(id, { ...o, bus: 'amb' }) }); this.bereit = true; this.umgebung.regler(this.umfeld); if (this.zeit !== undefined) this.musik.jahr = this.zeit; if (this.stimmung) this.musik.mood(...this.stimmung); if (!live) return;
    Promise.resolve(this.V.fuelle?.()).catch(() => { }); this.takt = setInterval(() => { if (this.jetzt() - this.letzt > 0.3) this._arbeite(0.25); }, 250); const wach = () => { if (C.state !== 'running' && !document.hidden) C.resume().catch(() => { }); }; for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wach, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { const t = C.currentTime, s = this.schalter.gain; clearTimeout(this.schlaf); s.cancelScheduledValues(t); if (document.hidden) { s.setTargetAtTime(0, t, 0.08); this.schlaf = setTimeout(() => C.suspend().catch(() => { }), 450); } else C.resume().then(() => { s.setTargetAtTime(1, C.currentTime, 0.25); }).catch(() => { }); }); // im Hintergrund schweigt das Spiel
  }
  _reg(b) { const v = kl(this.vol[b] ?? 1); return v * v * ABGLEICH[b]; }
  volume(bus, v) { bus = BUSNAME[bus] || bus; if (!(bus in VOREIN)) return; this.vol[bus] = kl(+v || 0); const n = bus === 'master' ? this.haupt : this.B?.[bus]; if (n) n.gain.setTargetAtTime(this._reg(bus), this.jetzt(), 0.04); }
  listener(x, z, dist = 46, yaw = 0) { const h = this.hoer; h.x = x; h.z = z; h.d = dist; h.s = sin(yaw); h.c = cos(yaw); }
  update(dt = 0.016) { if (!this.bereit) return; this.t0 += dt; if (this.t0 < 0.1) return; const d = this.t0; this.t0 = 0; this._arbeite(d); }
  _arbeite(dt) {
    const t = this.jetzt(); this.letzt = t; if (this.vol.music * this.vol.master > 0) this.musik.update(t); // stummgeschaltet wird auch nicht komponiert
    this.umgebung.update(dt, t); this.an = this.an.filter(s => s.ende > t);
    for (const s of this.an) if (s.x !== undefined && s.ende - t > 0.4) { const P = this._ort(s.x, s.z, s.G.weit); s.v.gain.setTargetAtTime(s.vol * P.g, t, 0.12); s.p?.pan.setTargetAtTime?.(P.pan, t, 0.12); s.f?.frequency.setTargetAtTime(P.tief, t, 0.12); }
    if (this.weltT && t - this.weltT > 3) this.welt(null); // die Welt meldet sich nicht mehr: Hauptmenü oder Ladebild
    if (this.schleifen.size && this._rittRuht(this.w)) {
      for (const [k, s] of this.schleifen) if (s.id === 'gallop' && k.startsWith('welt:')) this.loop(k, null, null);
    }
    const L = [...this.schleifen.values()].filter(s => s.v); for (const s of L) { s.P = s.x === undefined ? { g: 1, pan: 0, tief: 16000 } : this._ort(s.x, s.z, 1.1); s.soll = s.vol * s.P.g; } L.sort((a, b) => b.soll - a.soll).forEach((s, i) => { const an = i < 8 && s.soll > 0.015; if (an && s.ende < t + 0.35) this._glied(s, max(t, s.ende)); s.v.gain.setTargetAtTime(an ? s.soll / (1 + i * 0.12) : 0, t, 0.25); s.p?.pan.setTargetAtTime?.(s.P.pan, t, 0.2); s.f.frequency.setTargetAtTime(s.P.tief, t, 0.2); });
  }
  // Wie laut, von welcher Seite und wie dumpf klingt etwas an der Stelle x, z? Gehört wird vom Blickpunkt aus, je weiter herausgezoomt, desto ferner
  _ort(x, z, weit = 1) { const h = this.hoer, dx = x - h.x, dz = z - h.z, D = hypot(dx, dz, h.d * 0.5) / max(0.2, weit); return { D, g: 1.22 / (1 + (D / 27) ** 1.9), pan: kl((-h.c * dx + h.s * dz) / (h.d * 0.55 + 8), -1, 1) * 0.85, tief: max(700, 19000 * exp(-D / 42)) }; }

  play(id, o) {
    if (!this.bereit || (this.live && this.ctx.state !== 'running')) return; // im Hintergrund nichts ansammeln, sonst knallt bei der Rückkehr alles auf einmal
    const { x, z, rate = 1 } = o || {}; let vol = o?.vol ?? 1; const A = ALIAS[id]; if (A) id = Array.isArray(A) ? A[(this.zufall() * A.length) | 0] : A; const R = this.V.def(id); if (!R || R.still) { if (!this.fremd.has(id)) { this.fremd.add(id); console.warn('Unbekannter Klang: ' + id); } return; }
    if (R.g === 'stimme') vol *= 0.75; if (this.rede > 0) { if (EINZELN.has(R.g) || EINZELN.has(id)) return; if (R.g === 'volk') vol *= 0.5; } // Wer Worte spricht, dem redet keiner dazwischen: Einzelne schweigen, Mengen werden leiser
    const t = this.jetzt(), G = GRUPPE[R.g] || SONST, bus = o?.bus || G.bus; if (this.vol[bus] === 0 || this.vol.master === 0) return; const P = x !== undefined && x !== null && G.weit ? this._ort(x, z, G.weit) : null, laut = vol * (P ? P.g : 1); if (laut < 0.014 || t - (this.zuletzt.get(id) ?? -9) < (R.gap ?? 0.035)) return; this.zuletzt.set(id, t);
    if (id === 'feast') this.musik.einschub('feast', 50); else if (GELAEUT.has(id) && t > this.messe && t > this.musik.bis + 8) { this.messe = t + 420; this.musik.einschub('church', 45, 0.6); } // ein Fest ruft die Spielleute, Geläut in einer Musikpause manchmal die Schola
    const L = this.V.liste(id), los = B => { if (B.length && this.jetzt() - t < 0.35) this._setze(id, R, G, B, { x: P ? x : undefined, z, vol, rate, P, laut, bus, pan: o?.pan, fern: o?.fern }); }; if (L) los(L); else this.V.hol(id).then(los).catch(() => { });
  }
  // Vorrang: zu viele gleiche oder zu viele insgesamt? Dann weicht der leiseste, sofern der neue wichtiger ist
  _platz(id, R, G, wert, t) {
    let n = 0, m = 0, a = null, b = null, c = null; for (const s of this.an) { if (s.ende <= t) continue; if (s.id === id) { n++; if (!a || s.wert < a.wert) a = s; } if (s.G === G) { m++; if (!b || s.wert < b.wert) b = s; } if (!c || s.wert < c.wert) c = s; }
    for (const [voll, s] of [[n >= (R.max || 4), a], [m >= G.n, b], [this.an.length >= HOECHSTENS, c]]) if (voll) { if (!s || s.wert * (s.t < t - 0.5 ? 0.6 : 1) > wert) return false; if (this.an.includes(s)) this._weg(s, t); } return true;
  }
  _weg(s, t) { s.v.gain.cancelScheduledValues(t); s.v.gain.setTargetAtTime(0, t, 0.018); try { s.q.stop(t + 0.12); } catch { /* schon still */ } s.ende = 0; this.an = this.an.filter(x => x !== s); }
  _setze(id, R, G, L, o) {
    const C = this.ctx, t = this.jetzt(), wert = ((R.p ?? 3) + 1) * (0.35 + o.laut); if (!this._platz(id, R, G, wert, t)) return null;
    let i = (this.zufall() * L.length) | 0; if (L.length > 1 && i === this.folge.get(id)) i = (i + 1) % L.length; this.folge.set(id, i); const gleich = this.an.reduce((n, s) => n + (s.G === G && t - s.t < 0.3 ? 1 : 0), 0), vol = o.vol * (0.93 + 0.14 * this.zufall()) / (1 + 0.16 * gleich); // viele zugleich: jeder etwas leiser
    const q = C.createBufferSource(), v = C.createGain(), pan = o.pan ?? o.P?.pan ?? 0, tief = o.P?.tief ?? (o.fern ? 15000 * exp(-2.2 * o.fern) : 19000); q.buffer = L[i]; q.playbackRate.value = o.rate * (1 + G.streu * (this.zufall() * 2 - 1)); v.gain.value = vol * (o.P?.g ?? 1); let f = null, p = null, z = q; if (tief < 13000) { f = C.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = tief; z.connect(f); z = f; } z.connect(v); z = v; if ((pan || o.P) && C.createStereoPanner) { p = C.createStereoPanner(); p.pan.value = pan; z.connect(p); z = p; } z.connect(this.B[o.bus]);
    const nass = G.hall * (o.P ? 0.5 + o.P.D / 55 : 1) + (o.fern || 0) * 0.35; let h = null; if (nass > 0.02) { h = C.createGain(); h.gain.value = min(0.9, nass) * (o.bus === 'sfx' ? 1 : kl(this._reg(o.bus) / max(0.02, this._reg('sfx')), 0, 3)); z.connect(h); h.connect(this.hall); }
    const kurz = R.loop && q.buffer.duration > 4, /* aus einer langen Schleife nur ein Stück */ dauer = (kurz ? 2.4 : q.buffer.duration) / q.playbackRate.value; if (kurz) { const g = v.gain.value; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + 0.25); v.gain.setValueAtTime(g, t + dauer - 0.6); v.gain.linearRampToValueAtTime(0, t + dauer); q.start(t, this.zufall() * (q.buffer.duration - 3), 3); } else q.start(t); q.onended = () => { for (const n of [q, f, v, p, h]) try { n?.disconnect(); } catch { /* egal */ } }; const s = { id, G, q, v, p, f, x: o.x, z: o.z, vol, wert, t, ende: t + dauer }; this.an.push(s); if (G.duck) this.duck(min(G.duck, dauer * 0.85)); return s;
  }
  // Dauerklang an einem Ort. Gleicher Schlüssel = verschieben, null = ausblenden. Klänge ohne nahtlose Schleife (Marsch, Mühle, Karren) werden aus wechselnden Einzelklängen gekettet
  loop(key, id, o) {
    if (!this.bereit) return; const t = this.jetzt(), alt = this.schleifen.get(key); if (alt && (!o || alt.id !== id)) { this.schleifen.delete(key); alt.aus = true; if (alt.v) { const aus = alt.id === 'gallop' ? 0.09 : 0.25; alt.v.gain.cancelScheduledValues(t); alt.v.gain.setTargetAtTime(0, t, aus); for (const q of alt.q) try { q.stop(t + 6 * aus); } catch { /* schon still */ } if (!alt.q.size) for (const n of [alt.f, alt.v, alt.p]) n?.disconnect(); } } if (!o) return;
    if (alt && alt.id === id) {
      alt.x = o.x; alt.z = o.z; alt.vol = o.vol ?? 1;
      if (alt.rate !== o.rate) {
        alt.rate = o.rate;
        for (const q of alt.q) if (q.loop) q.playbackRate.setTargetAtTime(alt.basis * (o.rate ?? 1), t, 0.16);
      }
      return;
    }
    const s = { id, x: o.x, z: o.z, vol: o.vol ?? 1, rate: o.rate, q: new Set() }; this.schleifen.set(key, s); const A = ALIAS[id], echt = A ? (Array.isArray(A) ? A[0] : A) : id, R = this.V.def(echt); if (!R) return;
    this.V.hol(echt).then(L => { if (s.aus || !L.length) return; const C = this.ctx, G = GRUPPE[R.g] || SONST; s.L = L; s.G = G; s.f = C.createBiquadFilter(); s.f.type = 'lowpass'; s.v = C.createGain(); s.v.gain.value = 0; s.f.connect(s.v); let z = s.v; if (C.createStereoPanner) { z = s.p = C.createStereoPanner(); s.v.connect(z); } z.connect(this.B[G.bus]); s.ende = R.loop ? Infinity : 0; if (R.loop) this._glied(s, this.jetzt(), true); }).catch(() => { });
  }
  _glied(s, t, endlos = false) { let i = (this.zufall() * s.L.length) | 0; if (!endlos && s.L.length > 1 && i === s.i) i = (i + 1) % s.L.length; s.i = i; const q = this.ctx.createBufferSource(), b = s.L[i], r = 0.96 + 0.08 * this.zufall(); q.buffer = b; q.loop = endlos; if (endlos) s.basis = r; q.playbackRate.value = endlos ? r * (s.rate ?? 1) : r; q.connect(s.f); s.q.add(q); q.onended = () => { q.disconnect(); s.q.delete(q); if (s.aus && !s.q.size) for (const n of [s.f, s.v, s.p]) try { n?.disconnect(); } catch { /* egal */ } }; q.start(t, endlos ? this.zufall() * b.duration : 0); if (!endlos) s.ende = t + b.duration / r * (0.86 + 0.1 * this.zufall()); }
  // Die Stellung wird nur zweimal je Sekunde neu geholt. Bei Pause und Verlassen
  // des Feldes schon beim nächsten Mischpult-Takt ausblenden, auch während des Ladens.
  _rittRuht(w) {
    const g = globalThis.game;
    return !this.vol.master || !this.vol.sfx || w?.over?.stop || (g?.audio === this &&
      (g.world !== w || g.paused || !g.speed || g.szene || g.busy || g.gast));
  }
  // Welt abhorchen, alle halbe Sekunde rufen: Feuer, Mühlen, Marschtritt, rollendes Gerät klingen dann von selbst, und die Friedensmusik kennt die Jahreszeit
  welt(w, v) {
    if (!this.bereit) return;
    const t = this.jetzt(), neu = new Set();
    if (w && v) {
      const wechsel = w !== this.w;
      if (wechsel || w.t !== this.wt) { this.w = w; this.wt = w.t; this.wT = t; }
      this.jahr(w.time().season);
      const ruhe = this._rittRuht(w);
      for (const [k, id, x, z, vol, , rate] of dauerklaenge(w, v, { steht: t - this.wT > 1.2 })) {
        if (id === 'gallop') {
          if (ruhe) continue;
          if (wechsel) this.loop('welt:' + k, null, null);
        }
        neu.add('welt:' + k); this.loop('welt:' + k, id, { x, z, vol, rate });
      }
    }
    for (const k of [...this.schleifen.keys()]) if (k.startsWith('welt:') && !neu.has(k)) this.loop(k, null, null); this.weltT = w ? t : 0;
  }
  // Kurze Antwort einer Truppe: gemurmelte Silben. mood: pick, move, attack, no. Wer dieselbe Truppe siebenmal hintereinander anklickt, bekommt eine gereizte
  voice(kind, mood = 'pick') {
    if (!this.bereit) return; const t = this.jetzt(), S = (this.sprach ||= { t: -9, klick: -9, n: 0, kind: '' }); let m = LAUNE[mood] || 'select'; if (m === 'select') { S.n = S.kind === kind && t - S.klick < 2.5 ? S.n + 1 : 1; S.kind = kind; S.klick = t; if (S.n >= 7) { S.n = 0; m = 'no'; } else if (t - S.t < 1.3) return; } else if (t - S.t < 0.7) return; S.t = t;
    if (VIEH[kind]) this.play(VIEH[kind], { vol: 0.7 }); else this.play('v:' + sprecher(GESPANN.has(kind) ? 'engineer' : kind) + ':' + m, { pan: (this.zufall() * 2 - 1) * 0.15 });
  }
  // Jahreszeit 0..3 für die Friedensmusik; darf jederzeit gerufen werden
  jahr(n) { this.zeit = n; if (this.musik) this.musik.jahr = n; }
  mood(name, intensity = 0.5, jahr) { this.stimmung = [name, intensity, jahr]; this.musik?.mood(name, intensity, jahr); }
  ambience(A) { Object.assign(this.umfeld, A); this.umgebung?.regler(A); }
  // Musik und Umgebung zurücknehmen: duck(Sekunden) oder duck(Restpegel 0..1, Sekunden), etwa während jemand spricht
  duck(a = 2, b) { if (!this.bereit) return; const rest = b === undefined ? 0.32 : kl(a), secs = b ?? a, t = this.jetzt(), bis = t + secs; if (bis < this.duckBis) return; this.duckBis = bis; for (const [b, v] of [['music', rest], ['amb', min(1, rest + 0.18)]]) { const p = this.senk[b].gain; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.07); p.setTargetAtTime(1, bis, 0.45); } }
  // Solange jemand spricht (true … false), tritt alles andere zurück: Musik am weitesten, Umgebung, dann die Geräusche. Verschachtelte Rufe zählen mit
  sprechen(an, { rest = 0.4 } = {}) {
    this.rede = max(0, this.rede + (an ? 1 : -1)); if (!this.bereit) return; const t = this.jetzt(), still = this.rede > 0, zeit = still ? 0.05 : 0.28; for (const [n, v] of [[this.leise.music, rest], [this.leise.amb, min(1, rest + 0.1)], [this.leise.sfx, min(1, rest + 0.3)]]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(still ? v : 1, t, zeit); }
  }
  // Augenblicklicher Pegel am Ausgang in dB (Spitze, Effektivwert) und Zahl der Stimmen; für Prüfseiten
  pegel() { if (!this.kappe || !this.ctx) return { spitze: -99, rms: -99, stimmen: 0 }; if (!this.auge) { this.auge = this.ctx.createAnalyser(); this.auge.fftSize = 2048; this.kappe.connect(this.auge); } const d = (this._d ||= new Float32Array(this.auge.fftSize)); this.auge.getFloatTimeDomainData(d); let p = 0, q = 0; for (const v of d) { p = max(p, Math.abs(v)); q += v * v; } const dB = v => 20 * Math.log10(max(1e-5, v)); return { spitze: dB(p), rms: dB(sqrt(q / d.length)), stimmen: this.an.length }; }
}
