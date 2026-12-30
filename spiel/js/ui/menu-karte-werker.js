// Kartenbilder im Hintergrund: erzeugt die Karte und malt sie, damit das Menü flüssig bleibt.
import { generate } from '../sim/mapgen.js';
import { drawMap } from './mapimg.js';
onmessage = ({ data: { id, gen, map, size } }) => {
  try { const M = map || generate(gen), c = new OffscreenCanvas(size, size); drawMap(c.getContext('2d'), M, { size, schnee: M.season === 3 }); const bild = c.transferToImageBitmap(); postMessage({ id, bild, N: M.N, starts: M.starts, sites: M.sites?.length || 0, camps: M.camps?.length || 0 }, [bild]); } catch (e) { postMessage({ id, fehler: String(e?.stack || e) }); }
};
