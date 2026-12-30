// Welcher Stoff ist welches Teil? Uebersetzt Netze in die Lagen des Stoffstapels (stoffstapel.js) und bringt ihre uv auf eine einheitliche Mustergroesse.
//   ausForm(netz)   Netze aus troops.js, people.js, beasts.js, props.js: Stoff folgt aus alter Lage, Farbklasse und Farbe, das Mass aus Flaeche und uv-Flaeche je Teil
//   ausStoff(netz)  gebackene Netze: Stoffnummern aus stoffe.js, uv in Einheiten (docs: figures/netz.js)
// Netz = { f, u, idx } im Eckenformat von mesh.js. Beide geben ein neues Netz zurueck, das alte bleibt, wie es ist.
import { LAGE, KACHEL } from './stoffstapel.js';
import { STOFF } from './stoffe.js';
import { LAY } from '../textures.js';
import { CLS } from './mesh.js';
import { B } from './gelenke.js';

export const GLUT = 12; // leuchtet, hat kein Muster
export const STEIN = 13; // Lasten und Wurfsteine: kein Stoff im Stapel, das Material nimmt das glatteste Relief und legt matte Koernung darauf (skin.js)
// Zuschlag auf die Lage: Tuch ohne modellierte Falten, das Material legt sie als Relief hinein (skin.js). ROCK haengt frei, AERMEL liegt an. Gebackene Netze bringen ihre Falten selbst mit
export const ROCK = 16, AERMEL = 32;
// KRAGEN = Schulterkragen und Gugel gebackener Netze: glatt modelliert, das Material wirft weite Falten vom Hals herab. Die drei Zuschlaege sind Vielfache von 16, die Lage ist der Rest
export const KRAGEN = 48;
// Muster 8 (faux.w): Waffe oder Schild. Deren Hoehe zaehlt vom Griff und nicht vom Boden, sie werden also nicht nach Hoehe schmutzig. Tuch mit Wehen ist hier ein Wimpel am Schaft
export const GERAET = 8;
const HAENGT = new Set([B.SFL, B.SFR, B.SBL, B.SBR, B.RBL, B.RBR, B.CP1, B.CP2]), LEIB = new Set([...HAENGT, B.PEL, B.TOR, B.BRU, B.UAL, B.UAR, B.FAL, B.FAR, B.THL, B.THR, B.SHL, B.SHR]);
const L = LAGE, VON = new Map([[STOFF.HAUT, L.HAUT], [STOFF.WOLLE, L.WOLLE], [STOFF.LEINEN, L.LEINEN], [STOFF.LEDER, L.LEDER], [STOFF.HOLZ, L.HOLZ], [STOFF.KETTE, L.GEFLECHT], [STOFF.STAHL, L.STAHL], [STOFF.EISEN, L.EISEN], [STOFF.MESSING, L.STAHL], [STOFF.HAAR, L.HAAR], [STOFF.STEPP, L.STEPP], [STOFF.FELL, L.FELL], [STOFF.GLUT, GLUT]]);
const FEST = new Map([[LAY.COBBLE, L.GEFLECHT], [LAY.THATCH, L.HAAR], [LAY.STRAW, L.HAAR], [LAY.TIMBER, L.HOLZ], [LAY.PLANKS, L.HOLZ], [LAY.BARK, L.HOLZ], [LAY.WICKER, L.HOLZ], [LAY.SOIL, L.LEDER], [LAY.ROCK, STEIN], [LAY.ASHLAR, STEIN], [LAY.EMBER, GLUT]]);

// r, g, b = Farbbytes der Ecke (Wurzel der linearen Farbe, also ungefaehr so hell, wie das Auge sie sieht)
// tier = 'ross' oder 'tier': deren Tuchlage ist Fell, Decken in Herrschaftsfarbe und die helle Leinendecke des Streitrosses bleiben Tuch
export function stoffVon(lay, cls, team, r, g, b, tier) {
  if (cls === CLS.SKIN) return L.HAUT; if (cls === CLS.HAIR) return L.HAAR; if (cls === CLS.PIG || cls === CLS.PIGP || cls === CLS.HORSE) return L.HAUT; if (tier && cls === CLS.NONE && lay === LAY.CLOTH && !team && (r + g + b) / 3 < (tier === 'ross' ? 150 : 170)) return tier === 'ross' ? L.HAUT : L.FELL; if (cls >= CLS.COW) return L.FELL;
  const fest = FEST.get(lay); if (fest !== undefined) return fest; const hell = (r + g + b) / 3, bunt = Math.max(r, g, b) - Math.min(r, g, b);
  if (lay === LAY.METAL) return hell < 118 && bunt < 40 ? L.EISEN : L.STAHL; if (lay === LAY.LEAF) return r > g ? L.FELL : L.WOLLE;
  if (lay === LAY.CLOTH) return team || cls === CLS.CLOTH2 ? L.KOEPER : cls === CLS.NONE && hell > 165 && bunt < 45 ? L.LEINEN : L.WOLLE;
  return hell > 170 && bunt < 45 ? L.LEINEN : L.LEDER;
}

// Das Umrechnen alter Netze auf das neue Koerpermass (ecke() in put()) verschiebt Punkte, danach passt manche Normale nicht mehr zur Flaeche und die Stelle wird schwarz.
// Wo sie um mehr als etwa 60 Grad danebenliegt, kommt sie neu aus den anliegenden Dreiecken. Ecken am selben Ort mit derselben Normale bleiben zusammen, so entsteht keine Kante
function richten(f, idx) {
  const n = f.length / 8, von = new Map(), g = new Int32Array(n); let z = 0;
  for (let i = 0; i < n; i++) { const k = i * 8, s = `${Math.round(f[k] * 2e3)},${Math.round(f[k + 1] * 2e3)},${Math.round(f[k + 2] * 2e3)},${Math.round(f[k + 3] * 20)},${Math.round(f[k + 4] * 20)},${Math.round(f[k + 5] * 20)}`; let q = von.get(s); if (q === undefined) von.set(s, q = z++); g[i] = q; }
  const A = new Float64Array(z * 4);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 8, b = idx[t + 1] * 8, c = idx[t + 2] * 8, x1 = f[b] - f[a], y1 = f[b + 1] - f[a + 1], z1 = f[b + 2] - f[a + 2], x2 = f[c] - f[a], y2 = f[c + 1] - f[a + 1], z2 = f[c + 2] - f[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, w = x1 * y2 - y1 * x2, l = Math.hypot(x, y, w);
    for (let e = 0; e < 3; e++) { const q = g[idx[t + e]] * 4; A[q] += x; A[q + 1] += y; A[q + 2] += w; A[q + 3] += l; }
  }
  for (let i = 0; i < n; i++) { const k = i * 8, q = g[i] * 4, l = Math.hypot(A[q], A[q + 1], A[q + 2]); if (l < A[q + 3] * 0.3 || l < 1e-12) continue; const x = A[q] / l, y = A[q + 1] / l, w = A[q + 2] / l; if (x * f[k + 3] + y * f[k + 4] + w * f[k + 5] < 0.5) { f[k + 3] = x; f[k + 4] = y; f[k + 5] = w; } }
}

// Menschen haben Hals und Brustkorb als eigene Knochen, Tiere nicht. Waffen und Schilde haengen an den Knochen TR bis WS
const mensch = (u, n) => { for (let i = 0; i < n; i++) if (u[i * 12 + 4] >= B.NEK) return true; return false; };
function geraete(W, n) { for (let i = 0; i < n; i++) { const k = i * 12; if (!W[k + 11] && W[k + 4] >= B.TR && W[k + 4] <= B.WS) W[k + 11] = GERAET; } }
// Was schwingen soll und noch kein Wehen hat: Rockbahnen zum Saum hin, der Kragen an seinem Rand, der Gugelzipfel hinter dem Kopf. Alles klein, die Hoehe des Ausschlags steht in skin.js
const klemm = v => Math.min(1, Math.max(0, v));
function wehen(F, W, i, kragen) {
  const k = i * 12, b = W[k + 4], y = F[i * 8 + 1], z = F[i * 8 + 2]; if (W[k + 10]) return;
  if (HAENGT.has(b)) W[k + 10] = Math.round(15 * klemm((0.55 - y) / 0.26) ** 1.3); else if (kragen) W[k + 10] = Math.round(b === B.HEAD ? 26 * klemm((-z - 0.062) / 0.05) : 6 * klemm((0.775 - y) / 0.06));
}

// Eigenverschattung, die beim Backen fehlt, weil dort jedes Teil fuer sich steht: unter dem Kragen, unter dem Guertel, in der Achsel, zwischen den Beinen, unter dem Rock und auf der Innenseite des Schilds. Geht in die Verdeckung (fcol.w), kostet im Bild also nichts
const SCHENKEL = new Set([B.THL, B.THR]), UNTEN = new Set([...SCHENKEL, B.SHL, B.SHR]), ARM = new Set([B.UAL, B.UAR, B.FAL, B.FAR]), RUMPF = new Set([B.PEL, B.TOR, B.BRU]);
function verschatte(F, W, i, kragen) {
  const k = i * 12, q = i * 8, b = W[k + 4], x = F[q], y = F[q + 1], z = F[q + 2], innen = F[q + 3] * Math.sign(x), l = W[k + 8] % ROCK; let d = 1;
  if (b === B.WS) d = F[q + 5] < -0.3 ? 0.75 : 1; else if (b >= B.TR && b <= B.WS || l === L.HAAR || l === L.HAUT) return; // Haut und Haar bringen ihre Verdeckung gebacken mit
  else if (RUMPF.has(b)) { if (!kragen) d = 1 - 0.5 * klemm((y - 0.625) / 0.075) * klemm((0.80 - y) / 0.03); d *= 1 - 0.32 * klemm((0.572 - y) / 0.008) * klemm((y - 0.515) / 0.045); }
  else if (HAENGT.has(b)) d = F[q + 3] * x + F[q + 5] * z < -0.02 ? 0.45 : 1 - 0.32 * klemm((0.572 - y) / 0.008) * klemm((y - 0.515) / 0.045);
  else if (UNTEN.has(b)) d = (1 - 0.6 * klemm((y - 0.265) / 0.10)) * (1 - 0.22 * klemm(-innen));
  else if (ARM.has(b)) d = 1 - 0.45 * klemm(-innen) * klemm((y - 0.42) / 0.12);
  else if (b === B.NEK && !kragen) d = 0.62;
  W[k + 3] = Math.round(W[k + 3] * d);
}

export function ausForm({ f, u, idx }, tier = '') {
  const n = f.length / 8, F = f.slice(), W = u.slice(), up = new Int32Array(n), wurzel = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { up[i] = i; const k = i * 12; W[k + 8] = stoffVon(u[k + 8], u[k + 7], u[k + 9], u[k], u[k + 1], u[k + 2], tier); }
  // Teile finden: Ecken, die ueber Dreiecke zusammenhaengen
  for (let t = 0; t < idx.length; t += 3) for (const j of [idx[t + 1], idx[t + 2]]) { const a = wurzel(idx[t]), b = wurzel(j); if (a !== b) up[b] = a; }
  const ort = new Float64Array(n), bild = new Float64Array(n), N = new Float64Array(n * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 8, b = idx[t + 1] * 8, c = idx[t + 2] * 8, x1 = f[b] - f[a], y1 = f[b + 1] - f[a + 1], z1 = f[b + 2] - f[a + 2], x2 = f[c] - f[a], y2 = f[c + 1] - f[a + 1], z2 = f[c + 2] - f[a + 2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2, w = wurzel(idx[t]);
    ort[w] += Math.hypot(nx, ny, nz); bild[w] += Math.abs((f[b + 6] - f[a + 6]) * (f[c + 7] - f[a + 7]) - (f[c + 6] - f[a + 6]) * (f[b + 7] - f[a + 7])); N[w * 3] += Math.abs(nx); N[w * 3 + 1] += Math.abs(ny); N[w * 3 + 2] += Math.abs(nz);
  }
  for (let i = 0; i < n; i++) {
    const w = wurzel(i), k = i * 8, z = KACHEL[W[i * 12 + 8]] || 1; let s = Math.sqrt(ort[w] / bild[w]);
    if (s > 0 && s < 20) { F[k + 6] = f[k + 6] * s * z; F[k + 7] = f[k + 7] * s * z; } // uv in Einheiten, dann Kacheln je Einheit
    else { const x = N[w * 3], y = N[w * 3 + 1], q = N[w * 3 + 2]; F[k + 6] = (x > y && x > q ? f[k + 2] : f[k]) * z; F[k + 7] = (y > x && y > q ? f[k + 2] : f[k + 1]) * z; } // ohne brauchbare uv: flach von der breitesten Seite
  }
  if (!tier) for (let i = 0; i < n; i++) { const k = i * 12, l = W[k + 8]; if (l >= L.WOLLE && l <= L.STEPP && LEIB.has(u[k + 4])) W[k + 8] = l + (HAENGT.has(u[k + 4]) || HAENGT.has(u[k + 5]) ? ROCK : AERMEL); }
  if (!tier) { geraete(W, n); for (let i = 0; i < n; i++) { if (W[i * 12 + 8] >= ROCK && W[i * 12 + 8] < AERMEL) wehen(F, W, i, false); verschatte(F, W, i, W[i * 12 + 9] > 127 && F[i * 8 + 1] > 0.66); } }
  richten(F, idx); return { f: F, u: W, idx };
}

// Flächen in Herrschaftsfarbe sind mit Falten und Schmutz auf gut die Hälfte der Helligkeit gebacken, die das Tuch der alten Figuren hat. Aus der Spielkamera wird Blau damit fast schwarz, deshalb hier heller. Das Bild quadriert den Wert
const HELL = 1.3;
// Zusammenhaengende Tuchstuecke in Herrschaftsfarbe, die ganz an Hals, Brust und Kopf haengen und auf den Schultern liegen. Nur ganze Stuecke, denn die Lage darf im Dreieck nicht wechseln
function kragenteile(F, W, idx, n) {
  const up = new Int32Array(n), wurzel = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, ja = new Uint8Array(n).fill(1), OBEN = new Set([B.NEK, B.BRU, B.CLL, B.CLR, B.HEAD, B.UAL, B.UAR]), MITTE = new Set([B.NEK, B.BRU, B.HEAD]), mitte = new Uint8Array(n); for (let i = 0; i < n; i++) up[i] = i;
  for (let t = 0; t < idx.length; t += 3) for (const j of [idx[t + 1], idx[t + 2]]) { const a = wurzel(idx[t]), b = wurzel(j); if (a !== b) up[b] = a; }
  const breit = new Float32Array(n); for (let i = 0; i < n; i++) { const w = wurzel(i), k = i * 12; if (W[k + 8] !== L.WOLLE || W[k + 9] < 128 || !OBEN.has(W[k + 4]) || F[i * 8 + 1] < 0.66) ja[w] = 0; if (MITTE.has(W[k + 4])) mitte[w] = 1; breit[w] = Math.max(breit[w], Math.abs(F[i * 8])); }
  return i => { const w = wurzel(i); return ja[w] === 1 && mitte[w] === 1 && (breit[w] > 0.10 || W[i * 12 + 4] === B.HEAD); };
}
// Zwei Dinge hingen starr am Becken und standen waagerecht nach hinten, sobald sich jemand bückte. Die Mitte des Unterfutters, das den Rock nach unten schließt, stach als Zacken heraus: Sie geht mit beiden Schenkeln und bleibt so unter dem Stoff.
// Was am Gürtel hängt (Laterne, Korb, Fische, Beutel), geht mit der hinteren Rockbahn seiner Seite und hängt damit immer senkrecht. Ändert f und u. Unter dem Bund (0,55) gehört sonst nichts allein dem Becken
const ROCKECKE = new Set([B.SFL, B.SFR, B.SBL, B.SBR, B.RBL, B.RBR]), TIEFE = 175;
export function haenge(f, u, idx) {
  let m = null; const n = f.length / 8, r = i => Math.hypot(f[i * 8], f[i * 8 + 2]), schenkel = (i, w) => { const k = i * 12; u[k + 4] = B.THL; u[k + 5] = B.THR; u[k + 6] = w; };
  // Die eingebackene Dunkelheit gilt für den Stehenden: Futter und Tuch unter der Schürze sind fast schwarz, weil man sie da nicht sieht. In der Hocke liegen sie offen und sahen aus wie Löcher im Kittel.
  // Auch die Innenseite war dort schwarz, weil sie im eigenen Schatten liegt. Tuch lässt Licht durch: Sie nimmt das Licht von oben (vorn liegt der Stoff auf den Schenkeln, dort zeigt z nach oben, hinten y) und ist heller gefärbt
  for (let i = 0; i < n; i++) if (ROCKECKE.has(u[i * 12 + 4])) {
    const k = i * 8, c = i * 12; u[c + 3] = Math.max(u[c + 3], TIEFE); if (f[k] * f[k + 3] + f[k + 2] * f[k + 5] > -0.3 * r(i)) continue; const v = (f[k + 2] / (r(i) || 1) + 1) / 2; f[k + 3] = 0; f[k + 4] = 1 - v; f[k + 5] = v; u[c + 3] = 235; for (let q = 0; q < 3; q++) u[c + q] = Math.min(255, u[c + q] * 1.45);
  }
  for (let i = 0; i < n; i++) {
    const k = i * 12, x = f[i * 8], y = f[i * 8 + 1]; if (u[k + 4] !== B.PEL || u[k + 6] > 1 || y > 0.545 || y < 0.18) continue;
    if (r(i) < 0.004) { schenkel(i, 128); (m ||= new Uint8Array(n))[i] = 1; } else u[k + 4] = u[k + 5] = x > 0 ? B.SBL : B.SBR;
  }
  // Auch der Ring um die Mitte geht mit den Schenkeln, dicht unter dem Schritt, nur der Rand mit dem Saum. Sonst spannt sich das Futter in der Hocke vor den Schienbeinen, und die Knie stoßen hindurch
  if (m && idx) { for (let neu = true; neu;) { neu = false; for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if ((m[a] || m[b] || m[c]) && !(m[a] && m[b] && m[c])) { m[a] = m[b] = m[c] = 1; neu = true; } } } let R = 0; for (let i = 0; i < n; i++) if (m[i]) R = Math.max(R, r(i)); for (let i = 0; i < n; i++) if (m[i]) { const k = i * 8, c = i * 12, innen = r(i) < R * 0.72; for (let q = 0; q < 3; q++) u[c + q] *= [0.92, 0.84, 0.74][q]; u[c + 3] = Math.max(u[c + 3], TIEFE); f[k + 3] = 0; f[k + 4] = innen ? 0.3 : 1; f[k + 5] = innen ? 0.95 : 0; } /* wie das Innere eines Rocks: Es schaut zum Boden und wäre sonst schwarz, sobald man es in der Hocke sieht */ for (let i = 0; i < n; i++) if (m[i] && r(i) < R * 0.72) { f[i * 8 + 1] = Math.max(f[i * 8 + 1], r(i) < 0.004 ? 0.44 : 0.415); if (r(i) > 0.004) schenkel(i, Math.round(255 * Math.max(0, Math.min(1, 0.5 - f[i * 8] / 0.09)))); } }
  return u;
}
// tier: Tiere haben andere Gelenke unter denselben Nummern, für sie gilt die Rockregel nicht (Schafe lagen sonst als flache Decke über ihren Hufen)
export function ausStoff({ f, u, idx }, tier = false) {
  const F = f.slice(), N = f.length / 8, leute = tier !== true && mensch(u, N), W = tier === true ? u.slice() : haenge(F, u.slice(), idx); for (let i = 0, n = f.length / 8; i < n; i++) {
    const l = W[i * 12 + 8] = VON.get(u[i * 12 + 8]) ?? L.WOLLE; F[i * 8 + 6] *= KACHEL[l] || 1; F[i * 8 + 7] *= KACHEL[l] || 1;
    if (W[i * 12 + 9] > 127) for (let c = i * 12; c < i * 12 + 3; c++) W[c] = Math.min(255, W[c] * HELL);
  }
  if (leute) { geraete(W, N); const kragen = kragenteile(F, W, idx, N); for (let i = 0; i < N; i++) { const q = kragen(i); wehen(F, W, i, q); verschatte(F, W, i, q); if (q) W[i * 12 + 8] += KRAGEN; } }
  return { f: F, u: W, idx };
}
