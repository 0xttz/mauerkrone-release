// Spielleute: spielt aufgenommene Musikstücke nach der Lage im Spiel. Dieselben Griffe wie der errechnete Spielmann (Musik in music.js), der alles übernimmt, wofür es keine Aufnahme gibt.
//   mood(name, stärke 0..1, jahreszeit) gewünschte Stimmung · einschub(name, sekunden, stärke) Fest oder Choral dazwischen · update(t) mindestens zweimal je Sekunde · jahr 0..3
// Regeln: Gefahr unterbricht sofort, Ruhe kommt langsam zurück. Friedliche Stücke dürfen ausspielen, danach gehört die Bühne eine Weile Wind und Vögeln. Kein Stück kommt wieder, solange andere dran sind.
import { stimmung } from './music.js';
const { min, max } = Math, kl = v => min(1, max(0, v));
const RANG = { menu: 0, peace: 0, march: 0, night: 0, feast: 0, church: 0, tense: 1, intrigue: 1, battle: 2, victory: 3, defeat: 3 }, NAME = { tension: 'tense' };
// Pause nach einem Stück in Sekunden (von, bis); null: nichts mehr. Bei Kampf überlappen die Stücke stattdessen
const PAUSE = { menu: [7, 14], peace: [55, 135], march: [25, 55], night: [50, 110], tense: [9, 24], intrigue: [12, 28], battle: [0, 0], victory: null, defeat: null, feast: [4, 8], church: [20, 40] }, UEBERLAPP = 2.2, TITEL = 2.5; // TITEL: Im Hauptmenü gibt es nichts, was sie verdecken könnte, dort spielt sie 8 dB lauter als in der Partie
const MERK = 'mauerkrone.spielleute';

export class Spielleute {
  // A: Aufnahmen (aufnahmen.js), maschine(ziel) → errechneter Spielmann
  constructor(ctx, ziel, A, maschine, { zufall = Math.random } = {}) {
    this.ctx = ctx; this.A = A; this.zufall = zufall; this.aus = ctx.createGain(); this.aus.connect(ziel); this.zweig = ctx.createGain(); this.zweig.gain.value = 0; this.zweig.connect(ziel); this._maschine = maschine; this.alt = null; this.jahr = null; this.i = 0.5; this.m = null; this.wunsch = null; this.gast = null; this.seit = -99; this.t = 0; this.bis = 0; this.naechst = 0; this.P = []; this.holt = null; this.lager = new Map(); this.gen = 0; this.mitAlt = false;
    try { this.folge = JSON.parse(localStorage.getItem(MERK)) || []; } catch { this.folge = []; }
  }
  get hall() { return this.alt?.hall; }
  mood(name, staerke = 0.5, jahr) { const s = stimmung(name), m = NAME[s.m] || s.m, w = this.wunsch; if (jahr !== undefined) this.jahr = jahr; if (!w || w.m !== m || w.j !== s.jahr) this.wunsch = { m, j: s.jahr, t: this.t }; this.wunsch.i = kl(staerke); this.wunsch.name = name; }
  einschub(m, sek = 45, i = 0.7) { if (this.mitAlt && !this.auswahl(m).length) { this.alt.einschub(m, sek, i); return; } this.gast = { m, i, bis: this.t + sek, t: this.t, name: m }; }

  // ---------- Auswahl ----------
  jahreszeit() { return this.wunsch?.j ?? this.jahr ?? null; }
  // Im Winter nur, was in den Winter passt; sonst alles Übrige, die Jahreszeit entscheidet nur, was zuerst drankommt
  auswahl(m, i = this.i) {
    const M = this.A.musik, w = this.jahreszeit() === 3, L = Object.keys(M).filter(n => M[n].m === m || M[n].auch?.includes(m)); if (m === 'battle') { const p = L.filter(n => (M[n].kraft ?? 0) <= i + 0.05); return p.length ? p : L; } if (m !== 'peace' && m !== 'night') return L;
    const kalt = Object.keys(M).filter(n => (M[n].jahr === 3 || M[n].auch?.includes('winter')) && (M[n].m === m || M[n].auch)), p = w ? kalt : L.filter(n => M[n].jahr !== 3); return p.length ? p : L;
  }
  _zieh(m) { const L = this.auswahl(m); if (!L.length) return null; const alter = n => { const k = this.folge.lastIndexOf(n); return k < 0 ? 999 : this.folge.length - k; }, S = L.sort((a, b) => alter(b) - alter(a)), frisch = S.filter(n => alter(n) === 999), jetzt = frisch.filter(n => this.A.musik[n].jahr === this.jahreszeit()); if (jetzt.length) return jetzt[(this.zufall() * jetzt.length) | 0]; return frisch.length ? frisch[(this.zufall() * frisch.length) | 0] : S[(this.zufall() * Math.max(1, S.length >> 1)) | 0]; } // das am längsten nicht gespielte Drittel bis zur Hälfte
  _gemerkt(n) { this.folge.push(n); if (this.folge.length > 40) this.folge.splice(0, 20); try { localStorage.setItem(MERK, JSON.stringify(this.folge)); } catch { /* dann eben ohne Gedächtnis */ } }
  _hol(n) { let b = this.lager.get(n); if (!b) { b = this.A.stueck(n).catch(e => { console.warn(`Musik ${n}: ${e.message}`); return null; }); this.lager.set(n, b); for (const k of [...this.lager.keys()].slice(0, -2)) this.lager.delete(k); } return b; } // höchstens zwei Stücke im Speicher

  // ---------- Ablauf ----------
  update(t = this.ctx.currentTime) {
    this.t = t; let W = this.wunsch; if (!W || !this.A.M) return; if (W.t > t) W.t = t; if (this.gast) { if (t > this.gast.bis && !this.P.some(p => p.gast && p.ende > t)) this.gast = null; else if ((RANG[W.m] || 0) === 0 && W.m !== 'menu' && (this.auswahl(this.gast.m).length || this.gast.m === this.m)) W = this.gast; }
    this.P = this.P.filter(p => p.ende > t); if (W.m !== this.m) { if (this._darf(W, t)) this._wechsle(W, t); } else if (W.i !== this.i) { this.i = W.i; this._staerke(t); }
    if (!this.m) return; if (this.mitAlt) { this.alt.jahr = this.jahr; this.alt.update(t); this.bis = this.alt.bis; return; }
    if (this.naechst === null || this.holt || t < this.naechst - 1.5) return; const n = this._zieh(this.m); if (!n) return; const g = this.gen; this.holt = n; this._hol(n).then(b => { if (g !== this.gen) return; this.holt = null; if (!b) { this.kaputt = (this.kaputt || 0) + 1; this.naechst = this.t + 5; if (this.kaputt > 3) this._altes(this.t); return; } this._spiel(n, b); });
  }
  _darf(W, t) { if (!this.m) return true; const a = RANG[W.m] || 0, b = RANG[this.m] || 0; if (b === 3) return a === 3 || W.m === 'menu' || (t > this.bis + 2 && t - W.t > 3) || t - this.seit > 90; if (a > b || W.m === 'menu' || this.m === 'menu') return true; if (a < b) return t - this.seit > 15 && t - W.t > 7; return t - W.t > 1.5; }
  _wechsle(W, t) {
    const alt = this.m, a = RANG[alt] || 0, b = RANG[W.m] || 0; this.m = W.m; this.i = W.i; this.seit = t; const sanft = alt && a === 0 && b === 0 && alt !== 'menu' && W.m !== 'menu' && W !== this.gast; // Tag und Abend: Das laufende Stück spielt zu Ende, danach zählt die neue Stimmung
    if (sanft && !this.mitAlt && this.auswahl(W.m).length) return; this.gen++; this.holt = null; const weg = !alt ? 0 : b > a ? (b === 3 ? 0.9 : 1.6) : a > 0 ? 6 : 2.6; this._still(t, weg);
    this.naechst = !alt ? t + 0.3 : b > a ? t + (b === 3 ? 0.35 : 0.5) : a > 0 ? t + weg + 8 + 10 * this.zufall() : W.m === 'menu' ? t + 1.2 : W === this.gast ? t + 1.5 : t + weg + 3 + 5 * this.zufall();
    if (this.auswahl(W.m).length) { this._zweig(t, 0, weg); this.mitAlt = false; if (b === 1) { const n = this._zieh('battle'); if (n) this._hol(n); } } else this._altes(t, W); // bei Gefahr liegt das erste Kampfstück schon bereit
  }
  // laufende Aufnahmen ausblenden
  _still(t, sek) { for (const p of this.P) { if (p.ende <= t) continue; const G = p.g.gain; G.cancelScheduledValues(t); G.setTargetAtTime(0, t, max(0.05, sek / 3.2)); const e = t + sek * 1.4 + 0.1; try { p.q.stop(e); } catch { /* schon still */ } p.ende = min(p.ende, e); } }
  _zweig(t, an, sek = 1) { this.zweig.gain.cancelScheduledValues(t); this.zweig.gain.setTargetAtTime(an, t, max(0.05, sek / 3.2)); }
  _altes(t, W = this.wunsch) { if (!this.alt) this.alt = this._maschine(this.zweig); this.mitAlt = true; this._zweig(t, 1, 0.4); this.alt.t = t; this.alt.mood(W.name, W.i, this.jahr ?? undefined); }
  _staerke(t) { const v = this._pegel(); for (const p of this.P) if (p.ende > t + 1 && !p.weg) p.g.gain.setTargetAtTime(p.a * v, t, 1.2); if (this.mitAlt) this.alt.mood(this.wunsch.name, this.i, this.jahr ?? undefined); }
  _pegel() { return this.m === 'battle' ? 0.72 + 0.28 * this.i : (this.m === 'tense' || this.m === 'intrigue') ? 0.7 + 0.3 * this.i : this.m === 'menu' ? TITEL : 1; }
  _spiel(n, b) {
    const { ctx } = this, e = this.A.musik[n], t = max(this.t + 0.06, this.naechst), q = ctx.createBufferSource(), g = ctx.createGain(), a = 10 ** ((e.g || 0) / 20), kampf = this.m === 'battle', ein = kampf ? (this.P.length ? UEBERLAPP * 0.7 : 0.08) : (this.m === 'tense' || this.m === 'intrigue') ? 1.2 : 0.05; q.buffer = b; q.connect(g); g.connect(this.aus); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a * this._pegel(), t + ein); q.start(t); const ende = t + b.duration; if (kampf) { g.gain.setValueAtTime(a * this._pegel(), ende - UEBERLAPP); g.gain.linearRampToValueAtTime(0, ende); }
    q.onended = () => { q.disconnect(); g.disconnect(); }; this.P.push({ n, q, g, a, ende, gast: this.gast?.m === this.m }); this.bis = ende; this._gemerkt(n); this.kaputt = 0; const p = PAUSE[this.m]; this.naechst = p === null ? null : kampf ? ende - UEBERLAPP : ende + p[0] + (p[1] - p[0]) * this.zufall(); this.stueck = n;
  }
}
