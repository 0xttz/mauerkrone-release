// Taktmesser: schreibt für jeden Rechentakt mit, wie lange er gedauert hat und welcher Teil der Simulation daran schuld war.
// Kein DOM, kein Teil des Spielstands, im Spiel und in Node derselbe. `world.messer = new Taktmesser()` genügt: world.tick() ruft auf(), nach jedem Abschnitt ph(…) und am Ende zu().
// Ohne Messer kostet das einen Vergleich je Abschnitt. Im Spiel liegt er unter game.takt, `game.takt.bericht()` nennt die Ausreißer samt Ursache.
export const PH = { WEG: 0, BAU: 1, ARBEIT: 2, VOLK: 3, HEER: 4, GERAET: 5, HOF: 6, WOCHE: 7, REST: 8, KI: 9 }; // KI + Nummer des Spielers
const NAMEN = ['Wegenetz', 'Gebäude', 'Arbeit', 'Volk', 'Heer', 'Gerät', 'Hof und Ereignisse', 'Woche', 'Rest'], K = PH.KI + 8;
export const phasenname = k => NAMEN[k] || 'KI ' + (k - PH.KI);
const rund = (x, n = 2) => +x.toFixed(n), jetzt = () => performance.now();

export class Taktmesser {
  // zahl = so viele Takte bleiben im Gedächtnis (Vorgabe: gut eine Stunde bei Tempo 1). uhr = Zeit in ms, Tests nehmen lieber die verbrauchte Rechenzeit
  constructor({ zahl = 36000, uhr = jetzt } = {}) {
    this.G = zahl; this.uhr = uhr; this.n = 0; this.i = 0; this.a = this.b = this.e0 = this.f0 = 0;
    this.T = new Int32Array(zahl); this.D = new Float32Array(zahl); this.P = new Float32Array(zahl * K); // Takt, Dauer, Dauer je Abschnitt
    this.N = new Int32Array(zahl); this.S = new Int32Array(zahl); this.F = new Uint8Array(zahl);          // Knoten der Wegsuche, größte einzelne Suche, neu gerechnete Gebietskarten
  }
  // ---------- Schreiben (aus world.tick) ----------
  auf(w) { const i = this.i = this.n % this.G; this.P.fill(0, i * K, i * K + K); this.T[i] = w.t; this.e0 = w.nav.expanded; this.f0 = w.nav.floods; w.nav.peak = 0; this.a = this.b = this.uhr(); }
  ph(k) { const t = this.uhr(); this.P[this.i * K + (k < K ? k : K - 1)] += t - this.a; this.a = t; }
  zu(w) { const i = this.i; this.ph(PH.REST); this.D[i] = this.a - this.b; this.N[i] = w.nav.expanded - this.e0; this.S[i] = w.nav.peak; this.F[i] = Math.min(255, w.nav.floods - this.f0); this.n++; }
  leer() { this.n = 0; }

  // ---------- Lesen ----------
  // Plätze im Ring, ältester zuerst. letzte = nur so viele vom Ende her, von/bis = nur diese Takte (beide eingeschlossen)
  *reihe({ letzte = Infinity, von = -Infinity, bis = Infinity } = {}) { const n = Math.min(this.n, this.G, letzte); for (let k = this.n - n; k < this.n; k++) { const i = k % this.G; if (this.T[i] >= von && this.T[i] <= bis) yield i; } }
  spitze(letzte = 600) { let m = 0; for (let k = Math.max(0, this.n - Math.min(letzte, this.G)); k < this.n; k++) { const d = this.D[k % this.G]; if (d > m) m = d; } return m; }
  // Ein Takt mit seiner Ursache: der teuerste Abschnitt und was die Wegsuche dabei zu tun hatte
  takt(i) { let k = 0; const o = i * K; for (let q = 1; q < K; q++) if (this.P[o + q] > this.P[o + k]) k = q; return { t: this.T[i], ms: rund(this.D[i]), phase: phasenname(k), davon: rund(this.P[o + k]), knoten: this.N[i], suche: this.S[i], karten: this.F[i] }; }
  // Dauer je Takt als [[Takt, ms]…], um zwei Läufe derselben Partie zu vergleichen: Was in beiden langsam war, ist Rechenlast, der Rest Zufall
  werte(o) { const L = []; for (const i of this.reihe(o)) L.push([this.T[i], rund(this.D[i], 3)]); return L; }
  // Übersicht: { n, mittel, p99, max, ueber4, ueber8, phasen: { Name: [Mittel, Spitze] }, ausreisser: [{ t, ms, phase, davon, knoten, suche, karten }] }. ab = erst ab so vielen ms ein Ausreißer, zahl = höchstens so viele nennen
  bericht({ ab = 4, zahl = 12, ...o } = {}) {
    const I = [...this.reihe(o)], n = I.length; if (!n) return { n: 0, mittel: 0, p99: 0, max: 0, ueber4: 0, ueber8: 0, phasen: {}, ausreisser: [] };
    const L = Float32Array.from(I, i => this.D[i]).sort(), sum = new Float64Array(K), top = new Float64Array(K); let s = 0, v4 = 0, v8 = 0; for (const i of I) { const d = this.D[i]; s += d; if (d > 4) v4++; if (d > 8) v8++; for (let k = 0; k < K; k++) { const p = this.P[i * K + k]; sum[k] += p; if (p > top[k]) top[k] = p; } }
    const phasen = {}; for (let k = 0; k < K; k++) if (top[k] > 0) phasen[phasenname(k)] = [rund(sum[k] / n, 3), rund(top[k])];
    return { n, mittel: rund(s / n, 3), p99: rund(L[Math.min(n - 1, Math.floor(n * 0.99))]), max: rund(L[n - 1]), ueber4: v4, ueber8: v8, phasen, ausreisser: I.filter(i => this.D[i] > ab).sort((a, b) => this.D[b] - this.D[a]).slice(0, zahl).map(i => this.takt(i)) };
  }
}
