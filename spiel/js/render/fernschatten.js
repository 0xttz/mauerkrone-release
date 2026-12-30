// Ein Schattenaufruf je Truppe statt einer je Mann-Variante. Seit im Glied drei bis sechs verschiedene Männer stehen, zeichnete die Schattenkarte jede Variante für sich, und jeder Aufruf kostet Rechenzeit.
// Ab der dritten Detailstufe (unter 90 Bildpunkten Höhe) unterscheiden sich ihre Schatten nicht mehr: Dort werfen alle Varianten einer Truppe den Schatten der einfachsten von ihnen, in einem Aufruf. Nah behält jeder seinen eigenen.
//   nimm(g, s) je sichtbarer Stufe s der Gruppe g, danach fertig(). Gerufen in FigureView.end() (figures.js). Ohne Speichermüll: Töpfe und Puffer bleiben liegen
const VARIANTE = /^(.*)#\d+$/, SCHRITT = 16; // Werte je Figur im Instanzpuffer, STRIDE in figures/skin.js

export class Fernschatten {
  constructor(view) { this.view = view; this.T = new Map(); this.L = []; }
  topf(g, s) { const m = VARIANTE.exec(g.id); if (!m) return null; const k = m[1] + (s.leute ? '' : '~'); let t = this.T.get(k); if (!t) { t = { name: k, S: [], n: 0, W: null }; this.T.set(k, t); this.L.push(t); } return t; }
  nimm(g, s) { if (s.topf === undefined) s.topf = this.topf(g, s); const t = s.topf; if (t !== null) t.S[t.n++] = s; }
  fertig() {
    for (let i = 0; i < this.L.length; i++) {
      const t = this.L[i], S = t.S, n = t.n; t.n = 0; let W = t.W; if (n < 2) { if (W !== null) { W.wurf.visible = false; W.prevAlle = -1; } continue; }
      let e = S[0], alle = 0; for (let j = 0; j < n; j++) { alle += S[j].n; if (S[j].wurfTris < e.wurfTris) e = S[j]; }
      if (W === null) { W = t.W = new e.constructor(this.view, 'fern:' + t.name, e.wurfNetz, false, true); W.prevAlle = -1; W.prevS = []; W.prevCounts = []; }
      else if (e.wurfTris < W.wurfTris) W.schatten(e.wurfNetz);
      let dirty = alle !== W.prevAlle || n !== W.prevS.length || W.dirty;
      if (alle > W.cap) { W.d = null; W.grow(Math.max(alle, W.cap * 2)); W.prevAlle = -1; dirty = true; }
      if (!dirty) {
        const ps = W.prevS, pc = W.prevCounts;
        for (let j = 0; j < n; j++) { const s = S[j]; if (s.dirty || s !== ps[j] || s.n !== pc[j]) { dirty = true; break; } }
      }
      if (dirty) {
        let q = 0; const z = W.d, ps = W.prevS, pc = W.prevCounts; ps.length = pc.length = n;
        for (let j = 0; j < n; j++) { const s = S[j], d = s.d, m = s.n * SCHRITT; z.set(d.subarray(0, m), q); q += m; ps[j] = s; pc[j] = s.n; s.wurf.visible = false; }
        W.wurf.geometry.instanceCount = alle; W.wurf.visible = true; W.range.count = q; W.buf.needsUpdate = true; W.prevAlle = alle; W.dirty = false;
      } else {
        for (let j = 0; j < n; j++) S[j].wurf.visible = false;
        W.wurf.geometry.instanceCount = alle; W.wurf.visible = true;
      }
    }
  }
  weg() { for (const t of this.L) t.W?.weg(); }
}
