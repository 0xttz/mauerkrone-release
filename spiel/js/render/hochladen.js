// Weniger Einzelsendungen an die Grafikkarte, dasselbe Bild. three.js (r188) schickt je Netz und Bild jede feste Liste (uniformArray, etwa die Laubfarben) neu und jeden geänderten Wert für sich:
// in einer großen Schlacht 1 800 Sendungen je Bild, davon 1 500 Kleinkram. Jede kostet hier Rechenzeit und im Grafikprozess noch eine eigene Kopie.
// Hier geht eine Liste nur hinaus, wenn sie sich geändert hat, und die geänderten Werte eines Netzes gehen in einem Stück: von der ersten bis zur letzten geänderten Stelle. Was dazwischen liegt, steht auf der Karte schon genauso.
//   sparsam(renderer) einmal nach renderer.init(). WebGL2 bleibt, wie es ist. renderer.backend.gespart zählt die ausgelassenen Sendungen
const KLEIN = 4096; // Bytes: Größere Listen zu vergleichen lohnt nicht
export function sparsam(renderer) {
  const B = renderer.backend; if (!B.isWebGPUBackend || B.gespart !== undefined) return; const wie = B.updateBinding.bind(B), kopien = new WeakMap(); B.gespart = 0;
  B.updateBinding = b => {
    const L = b.updateRanges, D = b.buffer; if (!ArrayBuffer.isView(D)) return wie(b);
    if (b.isUniformsGroup) {
      if (L.length < 2) return wie(b); let von = L[0].start, bis = von; for (const q of L) { if (q.start < von) von = q.start; if (q.start + q.count > bis) bis = q.start + q.count; }
      B.gespart += L.length - 1; B.device.queue.writeBuffer(B.get(b).buffer, von * D.BYTES_PER_ELEMENT, D, von, bis - von); return;
    }
    if (D.byteLength > KLEIN || D.byteLength & 3 || D.byteOffset & 3) return wie(b);
    const karte = B.get(b).buffer, len = D.byteLength >> 2; let K = kopien.get(b); // karte: Nach einem Neubau der Bindung ist der Speicher dort leer
    if (K && K.karte === karte && K.werte.length === len) {
      const neu = K.buf === D.buffer && K.off === D.byteOffset && K.len === len ? K.view : (K.buf = D.buffer, K.off = D.byteOffset, K.len = len, K.view = new Uint32Array(D.buffer, D.byteOffset, len));
      const W = K.werte; let i = 0; while (i < W.length && W[i] === neu[i]) i++; if (i === W.length) { B.gespart++; return; } W.set(neu);
    } else {
      const neu = new Uint32Array(D.buffer, D.byteOffset, len);
      kopien.set(b, K = { karte, werte: neu.slice(), buf: D.buffer, off: D.byteOffset, len, view: neu });
    }
    wie(b);
  };
}
