// Was die Baeume auf den Boden und ins Wasser werfen: im Herbst Laub in der Farbe des Baumes darueber, im Fruehling Buschwindroeschen unter dem noch lichten Laubdach.
// Zwei Bilder: `laubkarte` (je Kachel Farbe und Menge, folgt den Baeumen der Karte) und `kachelbild` (einzelne Blaetter und Blueten, 3,2 Einheiten breit). Im Alphakanal steht der Rang jedes Blattes:
// Je mehr liegt, desto mehr Raenge zeigt der Shader. So waechst der Teppich Blatt fuer Blatt, statt durchsichtig einzublenden. Ausserhalb von Herbst und Fruehling liest niemand die Bilder.
import * as THREE from '../../lib/three.webgpu.js';
import { texture, vec2, float, smoothstep } from '../../lib/three.tsl.js';
import { RNG, hash2 } from '../core/rng.js';
import { clamp as cl, lerp, TAU } from '../core/math.js';

// Herbstfarben je Baumart (Reihenfolge TREES: Fichte, Buche, Birke, Kiefer, Eiche, Laerche), dann Busch. Zwischen beiden Toenen streut jeder Baum. Auch flora.js liest von hier
export const HERBST = [null, ['#7e4c2b', '#ae8f40'], ['#b8983a', '#cdb052'], null, ['#5e4130', '#806c3a'], ['#b28a38', '#c2a04a'], ['#70452f', '#9c7f42']];
const WURF = [0, 1, 0.8, 0, 1, 0.55], KRONE = [2.1, 3.1, 1.9, 2.5, 3.8, 1.8]; // wie viel eine Art abwirft und wie breit
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

const S = 256, WEITE = 3.2; let _bild = null;
function kachelbild() {
  if (_bild) return _bild; const d = new Uint8Array(S * S * 4 * 2), R = new RNG(4711);
  const blatt = (n, i) => { // Blatt mit Mittelrippe; die seltenen Raenge zuerst, damit die haeufigen obenauf liegen
    const rang = 1 - i / n, x = R.range(0, S), y = R.range(0, S), a = R.range(0, TAU), l = R.range(5.5, 9), b = l * R.range(0.42, 0.62), c = Math.cos(a), s = Math.sin(a), q = R.next(), hell = R.range(0.62, 1.32), F = q < 0.10 ? [0.92, 1.22, 0.75] : q < 0.30 ? [0.72, 0.66, 0.70] : q < 0.45 ? [1.18, 1.10, 0.85] : [1, 1, 1], r = Math.ceil(l);
    for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const p = (u * c + v * s) / l, w = (v * c - u * s) / b, rand = (1 - p * p) * (0.86 + 0.14 * Math.cos(p * 14)); if (Math.abs(p) > 1 || Math.abs(w) > rand) continue; const o = (((y + v | 0) + S) % S * S + ((x + u | 0) + S) % S) * 4, t = hell * (w > 0 ? 1.08 : 0.90) * (Math.abs(w) < 0.16 ? 1.14 : 1); for (let k = 0; k < 3; k++) d[o + k] = cl(127 * F[k] * t, 0, 255); d[o + 3] = 255 * (1 - 0.92 * rang); }
  };
  for (let i = 0; i < 2300; i++) blatt(2300, i);
  const O = S * S * 4; for (let i = 0; i < O; i += 4) { d[O + i] = 24; d[O + i + 1] = 40; d[O + i + 2] = 11; }
  for (let i = 0; i < 620; i++) { // Buschwindroeschen: sechs Blaetter um eine gelbe Mitte, ein Teil halb geschlossen
    const rang = 1 - i / 620, x = R.range(0, S), y = R.range(0, S), a = R.range(0, TAU), l = R.range(3.4, 5.2), t = R.range(0.82, 1.06), r = Math.ceil(l);
    for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const h = Math.hypot(u, v) / l, w = Math.atan2(v, u) + a; if (h > 0.72 + 0.28 * Math.cos(w * 6)) continue; const o = O + (((y + v | 0) + S) % S * S + ((x + u | 0) + S) % S) * 4, F = h < 0.22 ? [150, 118, 26] : [168, 162, 140]; for (let k = 0; k < 3; k++) d[o + k] = cl(F[k] * t, 0, 255); d[o + 3] = 255 * (1 - 0.92 * rang); }
  }
  const t = new THREE.DataArrayTexture(d, S, S, 2); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (_bild = t);
}

export class Jahrdecke {
  constructor(L) { // L = Land aus terrain.js
    this.L = L; const n = L.E * L.E; this.data = new Uint8Array(n * 4); this.sum = new Float32Array(n * 4); this.t = 0; this.ab = -1; this.neu = true;
    const t = this.tex = new THREE.DataTexture(this.data, L.E, L.E); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.bild = kachelbild();
  }
  // Nur wenn etwas liegt und sich der Wald geaendert hat, hoechstens alle dreissig Sekunden: Laub bleibt ohnehin liegen, auch wenn der Baum schon fort ist. Beim ersten Mal in einem Zug, danach in Haeppchen je Bild, sonst ruckt es
  pflege(dt, liegt) { this.t += dt; if (this.ab >= 0) { this.malen(this.ab, 250); return; } if (!liegt || !this.neu || (this.t < 30 && this.gemalt)) return; this.t = 0; this.neu = false; this.malen(0, this.gemalt ? 250 : Infinity); this.gemalt = true; }
  // Baeume ab der Nummer von, hoechstens zahl davon. Ist der letzte eingetragen, entsteht das Bild
  malen(von = 0, zahl = Infinity) {
    const { E, M } = this.L, F = von ? this.sum : this.sum.fill(0), D = this.data, busch = rgb(HERBST[1][0]), T = this.ton ||= HERBST.map(h => h && h.map(rgb));
    const wirf = t => {
      const k = t.k | 0, w = WURF[k]; if (!w || t.st === 2) return; const g = t.g ?? 1, R = Math.min(4.3, Math.max(0.8, KRONE[k] * g * (t.s || 1) * 1.32)), u = t.x + M - 0.5, v = t.z + M - 0.5, f = hash2(Math.round(t.x * 64), Math.round(t.z * 64), 5) * 3.77 % 1, q = f * f * (3 - 2 * f), [A, B] = T[k];
      for (let j = Math.max(0, Math.ceil(v - R)); j <= v + R && j < E; j++) for (let i = Math.max(0, Math.ceil(u - R)); i <= u + R && i < E; i++) { const d = Math.hypot(i - u, j - v) / R; if (d >= 1) continue; const m = (1 - d) * 1.35 * w * Math.min(1, g * 1.5), o = (j * E + i) * 4; for (let c = 0; c < 3; c++) F[o + c] += lerp(A[c], B[c], q) * m; F[o + 3] += m; }
    };
    const A = this.L.world.trees || [], B = this.L.extraTrees || [], n = A.length + B.length, bis = Math.min(n, von + zahl); for (let i = von; i < bis; i++) wirf(i < A.length ? A[i] : B[i - A.length]); this.ab = bis < n ? bis : -1; if (bis < n) return;
    for (let o = 0; o < F.length; o += 4) { const m = F[o + 3]; for (let c = 0; c < 3; c++) D[o + c] = m ? F[o + c] / m : busch[c]; D[o + 3] = 255 * Math.min(1, m * 0.95); } this.tex.needsUpdate = true;
  }
  // TSL: [Farbe, Deckung] an einer Stelle. ort = verwackelte Lage fuer die Karte, uv = Lage fuer das Blattbild, dx, dy = deren Ableitungen (Welteinheiten), menge(k) = Dichte 0..1 aus der Menge k, blueten 0/1
  karte(ort) { return texture(this.tex, ort.add(this.L.M).div(this.L.E)).level(0); }
  blaetter(xz, dx, dy, ebene) { const dreh = v => vec2(v.x.mul(0.891).add(v.y.mul(0.454)), v.y.mul(0.891).sub(v.x.mul(0.454))).div(WEITE); return texture(this.bild, dreh(xz)).depth(ebene).grad(dreh(dx), dreh(dy)); }
  dispose() { this.tex.dispose(); }
}
// Wie viel vom Blatt mit Rang a sieht man bei Dichte d?
export const liegt = (a, d) => smoothstep(float(0.96).sub(d), float(1.08).sub(d), a).mul(smoothstep(0, 0.03, d));
