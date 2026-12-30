// Rechenknecht für den Ton: rechnet Musikzeilen, Hallräume und Umgebungsschleifen neben dem Spiel.
// Läuft als Worker; erlaubt die Umgebung keinen, rechnet die Werkbank dasselbe häppchenweise auf der Seite.
import { Stueck, SR } from './music.js';
import { SCHLEIFEN } from './ambience.js';
import { spiele } from './instrumente.js';
import { hallraum } from './dsp.js';

const STUECKE = new Map(); let neueste = 0;
// Auftrag ausführen. atme: Pause zwischen den Stimmen, damit Dringenderes dazwischenkann
export async function tu(a, atme) {
  switch (a.typ) {
    case 'raum': return hallraum(a.sr, a.o);
    case 'umgebung': return SCHLEIFEN[a.name](a.sr, a.v || 0);
    case 'neu': STUECKE.set(a.id, new Stueck(a.m, a)); for (const k of STUECKE.keys()) if (k < a.id - 2) STUECKE.delete(k); return {};
    case 'weiter': {
      const S = STUECKE.get(a.id); if (!S) throw new Error('Stück fehlt'); const Z = S.weiter(); if (!Z) { STUECKE.delete(a.id); return { ende: true, pause: S.pause }; }
      for (const s of Z.stimmen) { if (a.id < neueste) return { weg: true }; if (s.von <= (a.i ?? 1) + 0.3) s.K = spiele(s.n, s.N, s.sek, SR, (S.R.w() * 2 ** 31) | 0, s.o); s.anz = s.N.length; s.N = null; for (const d of s.K || []) for (let i = 0, e = 2000; i < e; i++) d[d.length - 1 - i] *= i / e; /* Ausklang nie abreißen lassen */ if (atme) await atme(); }
      return Z;
    }
  } throw new Error('unbekannter Auftrag ' + a.typ);
}
export const merke = a => { if (a.typ === 'neu') neueste = Math.max(neueste, a.id); };
const RANG = { raum: 0, neu: 1, weiter: 1, umgebung: 2 };

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const L = []; let laeuft = false; const kanal = new MessageChannel(), warten = []; kanal.port1.onmessage = () => warten.shift()?.(); const atme = () => new Promise(ok => { warten.push(ok); kanal.port2.postMessage(0); });
  const los = async () => { if (laeuft) return; laeuft = true; while (L.length) { L.sort((a, b) => RANG[a.a.typ] - RANG[b.a.typ] || a.nr - b.nr); const { nr, a } = L.shift(); try { const r = await tu(a, atme), T = []; for (const k of Array.isArray(r) ? r : (r.stimmen || []).flatMap(s => s.K || [])) T.push(k.buffer); self.postMessage({ nr, r }, T); } catch (e) { self.postMessage({ nr, fehler: String(e.message || e) }); } await atme(); } laeuft = false; };
  self.onmessage = ({ data }) => { merke(data.a); L.push(data); los(); }; self.postMessage({ da: true });
}

// Die Seite des Auftraggebers
export class Werkbank {
  // Meldet sich der Worker nicht (gesperrt, fremdes Protokoll, Absturz beim Laden), übernimmt die Seite
  constructor({ hier = false, geduld = 12000 } = {}) {
    this.nr = 0; this.offen = new Map(); this.w = null; this.kette = Promise.resolve(); if (hier) return;
    try { this.w = new Worker(new URL('./werker.js', import.meta.url), { type: 'module' }); } catch { return; }
    this.w.onmessage = ({ data }) => { this.lebt = true; const o = this.offen.get(data.nr); if (!o) return; this.offen.delete(data.nr); if (data.fehler) o.nein(new Error(data.fehler)); else o.ok(data.r); }; this.w.onerror = e => { e.preventDefault?.(); this._umzug(); }; this.w.onmessageerror = () => this._umzug(); setTimeout(() => { if (!this.lebt) this._umzug(); }, geduld);
  }
  auftrag(a) { return new Promise((ok, nein) => { const nr = ++this.nr; this.offen.set(nr, { a, ok, nein }); if (a.typ === 'neu') this.neu = a; if (this.w) this.w.postMessage({ nr, a }); else this._hier(nr); }); }
  // Worker verweigert oder gestorben: alles Offene hier nachholen
  _umzug() { if (!this.w) return; this.w.terminate(); this.w = null; const L = [...this.offen.keys()].sort((a, b) => a - b); if (this.neu && !L.some(n => this.offen.get(n).a === this.neu)) this.auftrag(this.neu).catch(() => { }); for (const n of L) this._hier(n); }
  _hier(nr) { const o = this.offen.get(nr), luft = () => new Promise(ok => (typeof requestIdleCallback === 'function' ? requestIdleCallback(ok, { timeout: 60 }) : setTimeout(ok, 4))); merke(o.a); this.kette = this.kette.then(luft).then(() => tu(o.a, luft)).then(o.ok, o.nein).finally(() => this.offen.delete(nr)); }
  ende() { this.w?.terminate(); this.w = null; this.offen.clear(); }
}
