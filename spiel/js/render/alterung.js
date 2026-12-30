// Alterskarten der Bauten: Was Jahre, Regen und Ausbesserung auf Dach, Wand und Balken hinterlassen, in Kachelgruppen statt je Ziegel gemalt. Gelesen von js/render/witterung.js.
// Eine Karte liegt über mehreren Wiederholungen der Baustoff-Textur (SKALA) und je Haus an anderer Stelle: So bricht sie die Kachel, und zwei gleiche Häuser altern verschieden.
//   R Helligkeit um 0,5 (Chargen, Läufer)   G Patina 0..1 (vergraut, verschmutzt)   B Moos und Flechten   A Ausbesserung: Dach neue Deckung, Stein alter Putz, Putz abgeplatzt
// Alles beim Laden gerechnet, 256 x 256, sechs Lagen, rund 2 MB samt Verkleinerungen.
import * as THREE from '../../lib/three.webgpu.js';
import { hash2 } from '../core/rng.js';
import { clamp, smooth } from '../core/math.js';
import { wolke } from './textures.js';

export const ALT = { KEINS: 0, DACH: 1, STROH: 2, STEIN: 3, PUTZ: 4, HOLZ: 5 };
export const REIHEN = 64; // Ziegelreihen je Dachkarte: 4 Wiederholungen zu 16. Ausbesserungen enden an einer Reihe, nie mitten im Ziegel
const S = 256, M = S - 1, LAGEN = 6;

export function alterslagen() {
  const D = new Uint8Array(S * S * 4 * LAGEN), N = { gross: wolke(S, 3, 3, 4, 701), quer: wolke(S, 4, 3, 4, 733), mittel: wolke(S, 14, 14, 3, 757), fein: wolke(S, 64, 64, 2, 787), bahn: wolke(S, 40, 3, 3, 811), lang: wolke(S, 22, 2, 2, 839) };
  for (let i = 0; i < S * S; i++) { D[i * 4] = 128; D[i * 4 + 1] = D[i * 4 + 2] = D[i * 4 + 3] = 0; }
  const an = (a, x, y) => a[(y & M) * S + (x & M)];
  const lage = (l, fn) => { let o = l * S * S * 4; for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { const q = fn(x, y, i); D[o++] = clamp(q[0], 0, 1) * 255; D[o++] = clamp(q[1], 0, 1) * 255; D[o++] = clamp(q[2], 0, 1) * 255; D[o++] = clamp(q[3], 0, 1) * 255; } };
  // Regenläufer: beginnen scharf unter einer Kante, werden nach unten breiter und verlieren sich. v zeigt nach oben. Negativ = heller, ausgewaschen
  const laeufer = (n, saat, lang, breit) => {
    const L = new Float32Array(S * S); for (let k = 0; k < n; k++) {
      const x0 = hash2(k, 1, saat) * S, y0 = hash2(k, 2, saat) * S, h = lang * (0.35 + 0.9 * hash2(k, 3, saat)), b = breit * (0.5 + hash2(k, 4, saat)), st = (hash2(k, 5, saat) < 0.26 ? -0.55 : 1) * (0.45 + 0.55 * hash2(k, 6, saat));
      for (let j = 0; j < h; j++) { const t = j / h, w = b * (0.55 + 0.75 * t), e = st * smooth(0, 0.05, t) * (1 - t) ** 0.8, y = Math.round(y0 - j), m = x0 + (an(N.mittel, y * 2, k * 37) - 0.5) * 3; for (let i = -Math.ceil(w); i <= w; i++) L[(y & M) * S + ((Math.round(m) + i) & M)] += e * Math.max(0, 1 - (i / w) ** 2) * (0.7 + 0.6 * an(N.fein, Math.round(m) + i, y >> 2)); }
    } return L;
  };
  // Flicken aus ganzen Ziegeln: Feld aus Zellen, der Rand springt je Reihe
  const flicken = (nx, ny, L, saat) => { const F = new Float32Array(nx * ny); for (const [cx, cy, w, h] of L) for (let j = 0; j < h; j++) { const a = Math.round(2.4 * hash2(j, cx, saat) - 1), b = Math.round(2.4 * hash2(j, cy, saat + 1) - 1); for (let i = a; i < w + b; i++) F[((cy + j) % ny) * nx + ((cx + i + nx) % nx)] = hash2(cx + i, cy + j, saat + 2) < 0.07 ? 0 : 0.72 + 0.28 * hash2(cx + i, cy + j, saat + 3); } return F; };

  // Hartes Dach: Ziegel kamen in Fuhren, jede etwas anders gebrannt. Dazwischen neuere Stellen, Schmutzbahnen zur Traufe und Flechten in Nestern
  const nx = 72, ny = REIHEN, neu = flicken(nx, ny, [[6, 8, 9, 7], [31, 38, 12, 6], [52, 14, 6, 11], [58, 50, 10, 5], [17, 53, 5, 8]], 907), bahnD = laeufer(46, 911, 95, 3.2);
  const fuhre = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) { let i = 0; while (i < nx) { const n = 2 + Math.floor(9 * hash2(i, j, 919)), v = hash2(i, j >> 1, 929) * 0.65 + hash2(i, j, 937) * 0.35; for (let k = 0; k < n && i < nx; k++, i++) fuhre[j * nx + i] = v; } }
  lage(ALT.DACH, (x, y, i) => { const r = Math.floor(y * ny / S), c = Math.floor(x * nx / S + (r & 1) * 0.5) % nx, q = r * nx + c, g = N.gross[i], f = N.fein[i], b = bahnD[i]; return [0.5 + 0.26 * (fuhre[q] - 0.5) + 0.22 * (N.quer[i] - 0.5) - 0.17 * b + 0.10 * (f - 0.5), smooth(0.28, 0.74, 0.62 * g + 0.38 * N.bahn[i]) * 0.9 + 0.25 * Math.max(0, b), smooth(0.50, 0.68, N.mittel[i] * 0.55 + N.quer[i] * 0.45) * (0.45 + 0.9 * f), neu[q]]; });

  // Stroh: nasse Mulden, grauer Belag, hellere Bunde, wo frisch gestopft wurde
  const bunde = [[52, 60, 38, 30], [170, 150, 46, 36], [214, 40, 26, 40]]; const bahnS = laeufer(34, 953, 120, 6);
  lage(ALT.STROH, (x, y, i) => { let a = 0; for (const [cx, cy, w, h] of bunde) { const dx = Math.abs(((x - cx + 384) & M) - 128) / w, dy = Math.abs(((y - cy + 384) & M) - 128) / h; a = Math.max(a, smooth(1.0, 0.72, Math.max(dx, dy) + 0.5 * (N.bahn[i] - 0.5) + 0.35 * (N.mittel[i] - 0.5))); } const g = N.gross[i]; return [0.5 + 0.36 * (N.quer[i] - 0.5) + 0.12 * (N.bahn[i] - 0.5) + 0.16 * (N.mittel[i] - 0.5) - 0.08 * bahnS[i], smooth(0.30, 0.66, g * 0.7 + N.bahn[i] * 0.3), smooth(0.50, 0.66, N.quer[i] * 0.6 + N.mittel[i] * 0.4), a]; });

  // Mauerwerk: Bauabschnitte in Lagen, Läufer unter Kanten, Reste von altem Kalkputz mit rissiger Kante
  const bahnW = laeufer(74, 967, 105, 3.4), zug = [], za = 36; for (let j = 0; j < za; j++) { const t = [], n = 3 + Math.floor(4 * hash2(j, 1, 971)); for (let k = 0; k < n; k++) t.push([(k + 0.7 * hash2(j, k, 973)) / n, hash2(j >> 1, k, 977) * 0.5 + hash2(j, k, 983) * 0.5]); zug.push(t); }
  lage(ALT.STEIN, (x, y, i) => { const t = zug[Math.floor(y * za / S)], u = x / S; let v = t[t.length - 1][1]; for (const e of t) if (u >= e[0]) v = e[1]; const p = 0.62 * N.quer[(i + 97) & (S * S - 1)] + 0.27 * N.mittel[i] + 0.11 * N.fein[i]; return [0.5 + 0.22 * (v - 0.5) + 0.24 * (N.gross[i] - 0.5) + 0.12 * (N.mittel[i] - 0.5) - 0.24 * bahnW[i], smooth(0.36, 0.72, 0.55 * N.gross[i] + 0.45 * N.lang[i]) + 0.18 * Math.max(0, bahnW[i]), smooth(0.48, 0.66, N.mittel[i] * 0.5 + N.quer[i] * 0.5), smooth(0.535, 0.60, p)]; });

  // Putz: Wolken vom Anstrich, Wasserfahnen, Schollen fallen ab. A steigt zum Loch hin an, 0,5 ist die Bruchkante
  const bahnP = laeufer(88, 991, 90, 3.0);
  lage(ALT.PUTZ, (x, y, i) => { const p = 0.60 * an(N.gross, x + 71, y + 33) + 0.30 * N.mittel[i] + 0.10 * N.fein[i]; return [0.5 + 0.30 * (N.quer[i] - 0.5) + 0.16 * (N.mittel[i] - 0.5) + 0.06 * (N.fein[i] - 0.5) - 0.23 * bahnP[i], smooth(0.38, 0.74, 0.5 * N.gross[i] + 0.5 * N.lang[i]) + 0.22 * Math.max(0, bahnP[i]), smooth(0.54, 0.70, N.mittel[i] * 0.45 + N.lang[i] * 0.55), clamp(0.5 + (p - 0.605) * 5, 0, 1)]; });

  // Holz: jeder Balken liest eine andere Bahn, darum vor allem Unterschiede quer zur Faser
  lage(ALT.HOLZ, (x, y, i) => [0.5 + 0.62 * (N.lang[i] - 0.5) + 0.30 * (N.bahn[i] - 0.5) + 0.12 * (N.fein[i] - 0.5), smooth(0.34, 0.68, N.lang[(i + 131) & (S * S - 1)] * 0.7 + N.mittel[i] * 0.3), smooth(0.56, 0.72, N.mittel[i]) * 0.6, 0]);

  const t = new THREE.DataArrayTexture(D, S, S, LAGEN); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
