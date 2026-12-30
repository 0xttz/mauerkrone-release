// Aufnahmen aus assets/klang/ statt errechneter Klänge. Steht zwischen dem Tonwerk (audio.js) und dem Vorrat (sfx.js) und hat dieselben Griffe:
//   liste(id) fertige Fassungen oder null · hol(id) Zusage darauf · def(id) Angaben zum Klang · fuelle() Häufiges vorab bereitlegen
//   dazu umgebung(name) Stereoschleife oder null · musik Verzeichnis der Stücke · vorladen(ids) etwa vor einem Gefecht
// Geladen wird erst bei Bedarf, das dauert wenige Millisekunden. Fehlt eine Datei oder lässt sie sich nicht lesen, spielt der errechnete Klang.
// Eine Datei enthält alle Fassungen eines Klangs hintereinander. Vorn steht ein kurzer Knack: Daran erkennt der Lader, um wie viel dieser Browser beim Entschlüsseln verschiebt.
// Verzeichnis assets/klang/klang.json und Dateien schreibt tools/klaenge.mjs, nicht von Hand ändern.
import { FOLGE, SFX, luft } from './sfx.js';
import { ERSATZ } from './ersatz.js';
const { min, max, abs, round } = Math;
const TAKT = 48000, KNACK = 0.02, RAND = 7200, HOECHSTENS = 520; // Zählung im Verzeichnis (Werte je Sekunde), Stelle des Knacks (s), Zugabe vor und hinter Schleifen (Werte), Sekunden Ton im Speicher
export const KAMPF = ['sword_a', 'sword_b', 'sword_c', 'shield', 'mail', 'mace', 'hit', 'bow', 'arrow_hit', 'arrow_stone', 'arrow_earth', 'arrow_fly', 'grunt_m', 'die_m', 'xbow', 'spear', 'stone_hit', 'crumble', 'stone_fall', 'collapse', 'splinter', 'ram', 'ladder', 'ladder_hit', 'catapult', 'trebuchet', 'volley', 'charge', 'horn_attack', 'gate_break', 'raze', 'fire_hit', 'throw', 'ballista'];

export class Aufnahmen {
  constructor(vorrat, { ort = new URL('../../assets/klang/', import.meta.url).href } = {}) {
    this.V = vorrat; this.ort = ort; this.da = new Map(); this.lauf = new Map(); this.kaputt = new Set(); this.R = new Map(); this.ctx = new Map(); this.zeit = { dateien: 0, ms: 0, sek: 0 }; this.M = null;
    this.bereit = fetch(ort + 'klang.json').then(r => (r.ok ? r.json() : null)).catch(() => null).then(m => { this.M = m || { klaenge: { ...ERSATZ }, umgebung: {}, musik: {} }; if (!m) for (const id in ERSATZ) this.kaputt.add(id); this.R.clear(); if (!m) console.warn('Aufnahmen fehlen, es spielen die errechneten Klänge'); return this.M; });
  }
  get musik() { return this.M?.musik || {}; }
  hat(id) { return !!this.M?.klaenge[id] && !this.kaputt.has(id); }
  // Angaben des errechneten Klangs gelten weiter (Gruppe, Vorrang, Abstand). Neue Kennungen bringen ihre eigenen mit
  def(id) { let R = this.R.get(id); if (R) return R; const e = this.M?.klaenge[id], V = this.V.def(id); if (!e || this.kaputt.has(id)) { R = V || (e ? { ...this.V.def(e.alt), ...ANGABEN(e) } : V); } else R = { ...V, ...ANGABEN(e), loop: e.loop || 0, still: 0 }; if (R && this.M) this.R.set(id, R); return R; }
  liste(id) { const d = this.da.get(id); if (d) { d.t = ++this.uhr; return d.L; } return this.M && !this.hat(id) && !this.M.klaenge[id]?.alt ? this.V.liste(id) : null; }
  uhr = 0;
  hol(id) { const d = this.da.get(id); if (d) return Promise.resolve(d.L); let P = this.lauf.get(id); if (!P) { P = this._hol(id).finally(() => this.lauf.delete(id)); this.lauf.set(id, P); } return P; }
  async _hol(id) {
    await this.bereit; const e = this.M.klaenge[id]; if (e && !this.kaputt.has(id)) try { const L = await this._lade(e); this._merke(id, L); return L; } catch (f) { this.kaputt.add(id); this.R.delete(id); console.warn(`Aufnahme ${id}: ${f.message}, es spielt der errechnete Klang`); }
    if (!e?.alt || this.V.def(id)) return this.V.hol(id); const L = (await this.V.hol(e.alt)).map(b => leiser(b, e.altvol ?? 1)); this._merke(id, L); return L;
  }
  _merke(id, L) { const sek = L.reduce((s, b) => s + b.duration * b.numberOfChannels, 0); this.da.set(id, { L, sek, t: ++this.uhr }); this.zeit.sek += sek; if (this.zeit.sek > HOECHSTENS) for (const [k, d] of [...this.da].sort((a, b) => a[1].t - b[1].t)) { if (this.zeit.sek <= HOECHSTENS * 0.85 || k === id) break; this.da.delete(k); this.zeit.sek -= d.sek; } } // lange nicht Gehörtes darf gehen, es ist in Millisekunden wieder da
  // Stereoschleife der Umgebung, sonst null
  async umgebung(name) { await this.bereit; const e = this.M.umgebung?.[name]; if (!e) return null; try { return (await this._lade({ ...e, t: [e.t[(Math.random() * e.t.length) | 0]] }))[0]; } catch (f) { console.warn(`Aufnahme Umgebung ${name}: ${f.message}`); return null; } }
  // Ein ganzes Musikstück als Puffer, gleich in der Abtastrate des Ausgangs, damit nichts umgerechnet wird
  async stueck(name, sr = this.rate || TAKT) { const e = this.musik[name], r = await fetch(this.ort + e.f + '?' + e.h); if (!r.ok) throw new Error('Datei fehlt'); return this._kontext(sr).decodeAudioData(await r.arrayBuffer()); }
  // Datei holen, entschlüsseln (macht der Browser nebenbei), in Fassungen teilen und auf Pegel bringen
  async _lade(e) {
    const t0 = performance.now(), r = await fetch(this.ort + e.f + '?' + e.h); if (!r.ok) throw new Error('Datei fehlt'); const roh = await r.arrayBuffer(), b = await this._kontext(e.sr || TAKT).decodeAudioData(roh), f = b.sampleRate / TAKT, K = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)), v = versatz(K[0], b.sampleRate), L = [];
    for (const [a, l, g = 0] of e.t) { const p = round((a + (e.loop ? RAND : 0)) * f) + v, n = min(round((l - (e.loop ? 2 * RAND : 0)) * f), b.length - p); if (n < 32) throw new Error('zu kurz'); const z = new AudioBuffer({ length: n, numberOfChannels: K.length, sampleRate: b.sampleRate }), s = 10 ** (g / 20); K.forEach((x, c) => { const y = z.getChannelData(c); for (let i = 0; i < n; i++) y[i] = x[p + i] * s; }); L.push(z); }
    this.zeit.dateien++; this.zeit.ms += performance.now() - t0; return L;
  }
  _kontext(sr) { let c = this.ctx.get(sr); if (!c) { try { c = new OfflineAudioContext(1, 1, sr); } catch { c = new OfflineAudioContext(1, 1, 44100); } this.ctx.set(sr, c); } return c; }
  // Nach dem Start: Bedienung, Bauen und Vögel gleich bereitlegen. Errechnet wird nur noch, wofür es keine Aufnahme gibt
  async fuelle() { await this.bereit; const L = [...FOLGE, 'close', 'scroll', 'wall', 'repair', 'stock', 'letter', 'horn_warn']; for (const id of L) if (this.hat(id)) { await this.hol(id); await luft(); } return this.V.fuelle(Object.keys(SFX).filter(id => !SFX[id].still && !this.hat(id))); }
  async vorladen(ids = KAMPF) { await this.bereit; for (const id of ids) if (this.hat(id) && !this.da.has(id)) { await this.hol(id); await luft(); } }
}
const ANGABEN = e => Object.fromEntries(['g', 'p', 'max', 'gap', 'duck'].filter(k => e[k] !== undefined).map(k => [k, e[k]]));
const leiser = (b, v) => { const z = new AudioBuffer({ length: b.length, sampleRate: b.sampleRate }), x = b.getChannelData(0), y = z.getChannelData(0); for (let i = 0; i < y.length; i++) y[i] = x[i] * v; return z; };
// Um wie viele Werte hat der Dekoder verschoben? Gesucht wird der Knack vor der ersten Fassung
function versatz(x, sr) { const n = min(x.length, round(0.095 * sr)); let m = 0, i = 0; for (let k = 0; k < n; k++) m = max(m, abs(x[k])); if (m < 0.2) return 0; while (abs(x[i]) < m * 0.4) i++; return i - round(KNACK * sr + 2 * sr / TAKT); }
