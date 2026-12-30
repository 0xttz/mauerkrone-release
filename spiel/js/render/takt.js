// Bildtakt: zählt Bildschirmbilder, statt Millisekunden zu schätzen. Reine Rechnung ohne Browser, geprüft in tests/bildtakt.mjs.
//   const takt = new Takt(); bei jedem requestAnimationFrame: if (takt.step(zeitstempel, fps, last)) zeichnen();
//   fps = fester Wunsch in Bildern je Sekunde (0 = selbst entscheiden) · last = Grafikzeit plus Rechenzeit eines Bildes in ms (0 = unbekannt)
//   hz = Takt des Bildschirms · k = jedes wievielte Bildschirmbild gezeichnet wird · ziel = k mal Bildschirmdauer in ms: so lange darf ein Bild dauern, bevor die Auflösung sinkt
// Gezeichnet wird immer im gleichen Abstand: ruhige 50 sehen flüssiger aus als 70 im Stolperschritt. Ein 60-Hz-Bildschirm bekommt 60, 120 Hz bekommen 60, 144 Hz bekommen 72.
// Um 100 Hz geht beides: jedes Bild, solange Luft ist, sonst jedes zweite. Erst wenn auch das nicht reicht, wird das Bild kleiner gerechnet; darum ist ziel dort immer zwei Bildschirmbilder lang.
//
// Wie schnell ist der Bildschirm? Der Browser verrät es nicht, man sieht nur die Abstände der Aufrufe. Unter Last werden sie länger, kürzer als ein Bildschirmbild höchstens durch Zittern. Kurze Abstände sind darum ein Beweis, lange nur ein Verdacht:
// 25 ms sind entweder ein Bildschirm mit 40 Hz oder einer mit 120, auf dem jedes Bild drei Bildschirmbilder braucht. Wer das verwechselt, gibt sich mit 40 Bildern zufrieden, statt die Auflösung zu senken.
// Bei Verdacht wird deshalb nachgesehen: Ein paar Aufrufe lang zeichnet und rechnet niemand, dann folgt jeder genau ein Bildschirmbild auf den vorigen. Bei einem wirklich anderen Bildschirm kostet das einmal rund 70 ms, bei Fehlalarm ein einziges Bildschirmbild.
const { round, floor, max, min, abs } = Math, RING = 40, TAKTE = [24, 25, 30, 48, 50, 60, 72, 75, 85, 90, 100, 120, 144, 165, 180, 200, 240]; // so schnell sind Bildschirme

const gleich = (a, b, t) => abs(a / b - 1) < t;
// Genauer Wert aus einem groben: Summe der Abstände durch Summe der Bildschirmbilder, dabei hebt sich Zittern auf
const fein = (a, d) => { for (let i = 0; i < 4; i++) { let S = 0, M = 0; for (const x of a) { const r = round(x / d); if (r <= 4) { S += x; M += r; } } d = S / M; } return d; };
// Liegen die Abstände auf dem Raster eines Bildschirms? WebKit stempelt unter Last, wann es gerade Zeit hatte; aus solchen Abständen lernt man nichts
const sauber = (a, d, grenze = min(1.45, d * 0.2)) => { let s = 0, n = 0; for (const x of a) { const r = round(x / d); if (r <= 4) { s += abs(x - r * d); n++; } } return n > a.length * 0.6 && s / n < grenze; };
// Liegen sie weit neben dem Raster? Ein überlastetes WebKit zittert um gut ein Zehntel von d, reiner Zufall wäre ein Viertel: Dann hat der Bildschirm einen anderen Takt
const daneben = (a, d) => { let s = 0; for (const x of a) s += abs(x - round(x / d) * d); return s / a.length > max(d * 0.17, 1.7); };
// Auf den nächsten üblichen Takt einrasten: Gemessene 58 Hz sind ein 60-Hz-Bildschirm und ein paar verspätete Zeitstempel. Mehr als 240 Hz bringt nichts, gezeichnet werden dort ohnehin 60
const rast = d => { const hz = min(1000 / d, 240), t = TAKTE.reduce((a, b) => (abs(b - hz) < abs(a - hz) ? b : a)); return gleich(hz, t, 0.07) ? 1000 / t : 1000 / hz; };

export class Takt {
  constructor() { this.buf = new Float32Array(RING); this.neu(); }
  // Anderer Bildschirm: von vorn messen. Bis der erste Wert steht, gelten 60 Hz
  neu() { this._glaube(1000 / 60, false); this.k = 1; this.fest = 0; this.beides = false; this.n = this.m = this.fehlt = this.zuletzt = this.oft = this.sicher = 0; this.vor = this.probe = null; this.raster = 0; this.sperre = 0; this.pause = 5000; this.seit = 0; this.warte = 5000; this.wechsel = -1e9; }
  get hz() { return round(1000 / this.D); }
  get ziel() { const z = (this.beides ? 2 : this.k) * this.D; return this.fest > 60 ? max(z, 1000 / 60) : z; } // wer fest 120 einstellt, bekommt so viele Bilder wie möglich, aber dafür wird nichts kleiner gerechnet

  // Bei jedem Bildschirmbild rufen. true = jetzt zeichnen
  step(now, fps = 0, last = 0) {
    const d = this.vor === null ? -1 : now - this.vor; if (d >= 0 && d < 1) return false; // noch dasselbe Bildschirmbild
    this.vor = now;
    if (d < 0 || d > 250) { this.n += d < 0 ? 1e6 : d / this.D; this.raster = now; this.probe = null; } // Anfang, Reiterwechsel, Ladepause: daraus lernt man nichts
    else if (this.probe) { if (!this._nachsehen(d, now)) return false; }
    else { // Gezählt wird am mitlaufenden Raster, nicht von Bild zu Bild, sonst schlägt Zittern doppelt durch. Verpasste Bildschirmbilder (q > 1) zählen mit, sonst käme das nächste Bild noch später; q = 0 kommt nur vor, solange der Bildschirm schneller ist als gedacht
      const D = this.D, q = max(0, round((now - this.raster) / D)); this.raster += q * D; const e = now - this.raster; this.raster = abs(e) > D * 0.5 ? now : this.raster + e * 0.15;
      this.n += q; this.fehlt += ((q > 1 ? 1 : 0) - this.fehlt) * 0.04; this.buf[this.m++ % RING] = d; if (this.m % 10 === 0 && this.m >= 20) this._messen(now, last); if (this.probe) return false;
    }
    this._waehlen(now, fps, last); if (this.k > 1 && this.n < this.k) return false; this.n = 0; return true; // k = 1 heißt: jeder Aufruf, auch wenn er früher kommt als gedacht
  }

  // gesehen = solche Abstände kamen wirklich vor, der Bildschirm ist also mindestens so schnell. Am Anfang sind 60 Hz nur angenommen
  _glaube(d, gesehen = true) { this.roh = d; this.D = rast(d); this.gesehen = gesehen; }
  // Wie lange steht ein Bildschirmbild? Aussetzer machen Abstände nur länger, nie kürzer: das untere Fünftel zeigt grob den wahren Takt
  _messen(now, last) {
    const D = this.D, N = min(this.m, RING), a = this.buf.slice(0, N).sort(), u = a[floor(N * 0.2)], L = a.filter(x => x > u * 0.6 && x < u * 1.45), c = L.length, g = L.reduce((s, x) => s + x, 0) / c;
    let d = fein(a, D); const bleibt = gleich(d, D, 0.07) && g > D * 0.75 && g < D * 1.5; if (bleibt && sauber(a, d)) {
      this._glaube(this.roh + (d - this.roh) * 0.2); this.oft = 0; if (D > 17 && this.sicher < 3 && now >= this.sperre) this.probe = { d: this.roh, glatt: false, L: [] }; return; // Langsamer als 60 Hz ist selten: Das will dreimal gesehen sein, sonst reichen zwei verspätete Aufrufe für einen Irrtum, der unter Last nicht mehr auffällt
    }
    if (!bleibt) d = fein(a, g); if (bleibt || !(d < 45) || !sauber(a, d) || (d > D && c < N * 0.6)) d = daneben(a, D) ? 0 : D; // 0 = passt nicht, aber was es ist, sieht man nicht: Auf 144 Hz sehen Bilder mit abwechselnd zwei und drei Bildschirmbildern im Mittel aus wie 60 Hz
    if (d === D) { this.oft = 0; return; } this.oft = (d ? gleich(d, this.zuletzt, 0.05) : !this.zuletzt) ? this.oft + 1 : 1; this.zuletzt = d; if (this.oft < (d ? 3 : 5)) return; // erst wenn dreimal hintereinander dasselbe herauskommt, und bei 0 erst, wenn auch der älteste Abstand vom neuen Bildschirm stammt
    if (d && d < D) { this._glaube(d); this.oft = 0; return; }
    const r = round(d / D), glatt = !d || gleich(d / D, r, 0.03); if (now < this.sperre || (d && glatt && this.gesehen && last > D * (r - 1) * 0.85)) return; // Karte und Rechner sind so lange beschäftigt, wie es dauert: Das erklärt die Abstände, der Bildschirm ist unverdächtig
    this.probe = { d, glatt, L: [] };
  }
  // Nachsehen, während nichts gezeichnet wird. e = Abstand zum vorigen leeren Aufruf. true = die Antwort steht, weiterzeichnen
  _nachsehen(e, now) {
    const P = this.probe, D = this.D; P.L.push(e); let neu = D;
    if (!(P.glatt && gleich(e, D, 0.15))) { neu = 0; // Sonst ist alles beim Alten: ein Bildschirmbild wie eh und je, gebremst hat das Spiel. 0 = unklar
      const R = P.L.slice(1), n = R.length, t = R.reduce((s, x) => s + x, 0), neben = d => R.reduce((s, x) => s + (x < d / 2 ? 1 : abs(x / d - round(x / d))), 0) / n; if (n < 2) return false; // Der erste Abstand zählt nicht mit, da rechnet die Karte vielleicht noch am letzten Bild
      if (P.d && neben(P.d) < 0.2) neu = P.d; // wirklich so langsam. Sonst ist er schneller: länger hinsehen, damit sich das Zittern herausmittelt
      else if (t < 55 && n < 20) return false;
      else if (P.d) { // P.d ist ein ganzes Vielfaches des gesuchten Werts. Ohne Aussetzer sagt der Mittelwert, das Wievielfache, und stört sich nicht an Zittern. Mit Aussetzern hilft das gröbste Raster, auf dem alle Abstände liegen
        const v = P.d * n / t, r = max(1, round(v)), G = [2, 3, 4, 5, 6, 7, 8].map(q => neben(P.d / q)), g = min(...G);
        if (gleich(v, r, 0.09) && neben(P.d / r) < 0.3) neu = P.d / r; else if (g < 0.2) neu = P.d / (2 + G.findIndex(q => q <= g + 0.04)); else if (n < 8 && t < 200) return false;
      }
      else { const m = [...R].sort((a, b) => a - b)[n >> 2], x = t / R.reduce((s, x) => s + (x > m * 1.5 + 3 ? round(x / m) : 1), 0); if (x < D * 0.86 && sauber(R, x, 1.7)) neu = x; }
    }
    if (gleich(neu, D, 0.07)) { this._glaube(this.roh); this.sicher++; } else if (neu) { this._glaube(neu); this.sicher = 1; } this.pause = min(this.pause * 2, 120000); this.sperre = now + this.pause; // bis zum nächsten Nachsehen dauert es jedes Mal doppelt so lange
    this.probe = null; this.m = this.oft = 0; this.n = 1e6; this.raster = now; return true;
  }

  _waehlen(now, fps, last) {
    const D = this.D, hz = 1000 / D; this.fest = fps; this.beides = !fps && hz >= 76 && hz <= 110; if (fps > 0) { this.k = max(1, round(1000 / fps / D)); return; }
    if (!this.beides) { this.k = hz < 76 ? 1 : max(2, floor(hz / 58)); this.seit = now; return; } // so wenige, dass gerade noch 60 herauskommen
    this.k = min(this.k, 2); const schwer = last > D * 0.65 || this.fehlt > 0.07; if (schwer === (this.k === 2)) { this.seit = now; return; } // alles beim Alten. fehlt: Auch wer jedes zehnte Bildschirmbild verpasst, stolpert sichtbar, etwa wenn die Simulation zehnmal je Sekunde rechnet
    if (now - this.seit < (this.k === 1 ? 1000 : this.warte)) return; // schnell herunter, langsam wieder herauf
    this.k = 3 - this.k; this.seit = now; if (this.k === 2) this.warte = now - this.wechsel < 12000 ? min(this.warte * 2, 120000) : 5000; this.wechsel = now; // hielt der letzte Versuch nicht, dauert es bis zum nächsten doppelt so lange
  }
}
