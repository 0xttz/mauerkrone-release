// Was die Kapitel der Oberfläche liefern: Tafel und Weltbild, an einer Stelle abgeholt.
// Form der Daten: tafel(w, ctx) und weltbild(w, ctx) in js/sim/preussen.js.
//
// Hintertür für Entwickler, nur in der Browserkonsole und in Prüfläufen (tools/mac/pruef.mjs):
//   window.__tafelMehr = { wie: ['[H] drücken: hinlegen'], leiste: [{ was: 'liegen', n: 'Hinlegen', d: '…', taste: 'H' }] }
//   window.__weltbild  = { marken: [{ x: 100, z: 90, n: 'Weg nach Elbing', art: 'ziel' }] }
//   window.__weltbild  = (w, ctx, echt) => ({ … })      darf auch rechnen; echt = was das Kapitel selbst liefert
// Genannte Felder ersetzen die des Kapitels, alle anderen bleiben. Mit delete window.__weltbild ist alles wie vorher.
import { tafel, weltbild } from '../sim/preussen.js';

// sel: gewählte Einheiten, für leiste
export function tafelVon(w, sel = []) {
  const T = tafel(w, { sel }), mehr = globalThis.__tafelMehr;
  return T && !T.nurFrage && mehr ? { ...T, ...mehr } : T;
}

export function weltbildVon(w, ctx) {
  const W = weltbild(w, ctx), mehr = globalThis.__weltbild;
  if (!mehr) return W;
  return { ...W, ...(typeof mehr === 'function' ? mehr(w, ctx, W) : mehr) };
}
