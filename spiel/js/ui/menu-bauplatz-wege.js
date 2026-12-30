// Dieselben Fußwege in Kacheln wie in der Kartenwerkstatt, ohne erneutes Zeichnen.
import { generate, rate } from '../sim/mapgen.js';

onmessage = ({ data: { gen, map } }) => {
  try { postMessage(rate(map || generate(gen))); }
  catch { postMessage(null); }
};
