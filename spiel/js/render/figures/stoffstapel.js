// Stoffstapel der Figuren: zwölf Stoffe als zwei Texturreihen zu 256 x 256, erzeugt von tools/stoffe.mjs (docs/KUNST.md, Abschnitt 6).
//   Reihe a = Normale x, Normale y, Höhe, Rauheit      Reihe b = Helligkeit (mal 2 nehmen, Mittel 0,5), Maske, Metall, frei. Alles linear.
// stoffTex() gibt es sofort: Rauheit und Metall stimmen schon, nur das Muster fehlt. stoffeLaden() tauscht den Inhalt, die Textur bleibt dieselbe. Niemand muss warten.
// Eigene Verkleinerungsstufen, damit die Rauheit steigt, wo sich Normalen wegmitteln. three lädt sie nur bei CompressedArrayTexture hoch, bei DataArrayTexture bleiben sie leer. RGBA8 ist dort als Format vorgesehen.
// Nicht verwechseln: stoffe.js nebenan zählt die Stoffe in den gebackenen Netzen, LAGE hier die Lagen der Textur.
import * as THREE from '../../../lib/three.webgpu.js';
import { texture, positionView, normalView, faceDirection, vec3, float, dFdx, dFdy, cross, dot, max, sqrt, normalize } from '../../../lib/three.tsl.js';

export const LAGE = { HAUT: 0, WOLLE: 1, KOEPER: 2, LEINEN: 3, STEPP: 4, LEDER: 5, GEFLECHT: 6, STAHL: 7, EISEN: 8, FELL: 9, HAAR: 10, HOLZ: 11 };
// Kacheln je Einheit Figurhöhe (1,0 Einheit = 1,75 m): Textur-uv = Länge auf dem Körper in Einheiten mal KACHEL
export const KACHEL = [3, 5, 5, 6, 4, 4, 5, 3, 4, 4, 3, 4];
// Mittlere Rauheit und Metall je Lage, dazu ein Farbvorschlag (sRGB) für die Maske: Schmutz, Abrieb am Leder oder Rost
const SCHMUTZ = '#4a3f30', ROST = '#5c3a26', W = (rauheit, metall = 0, maske = SCHMUTZ) => ({ rauheit, metall, maske });
export const STOFFWERTE = [W(0.70), W(0.97), W(0.96), W(0.90), W(0.92), W(0.55, 0, '#8a6e4e'), W(0.50, 0.85, ROST), W(0.38, 0.985, ROST), W(0.60, 0.90, ROST), W(0.95), W(0.95), W(0.82)];

const S = 256, N = 12, STUFEN = 9, TEX = {}; let lauf = null, fertig = false;

export function stoffTex(reihe = 'a') {
  if (TEX[reihe]) return TEX[reihe]; const mips = [];
  for (let s = 0; s < STUFEN; s++) { const k = S >> s, n = k * k, d = new Uint8Array(n * 4 * N); STOFFWERTE.forEach((w, l) => { const t = reihe === 'a' ? [128, 128, 128, Math.round(w.rauheit * 255)] : [128, 0, Math.round(w.metall * 255), 0]; for (let i = l * n; i < (l + 1) * n; i++) d.set(t, i * 4); }); mips.push({ data: d, width: k, height: k }); }
  const t = TEX[reihe] = new THREE.CompressedArrayTexture(mips, S, S, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.name = 'stoffe-' + reihe; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export const stoffBereit = () => fertig;
// Lädt einmal, egal wie oft gerufen. Ergebnis true, oder false, wenn etwas fehlt: dann bleibt der neutrale Inhalt
export function stoffeLaden() {
  return lauf ||= Promise.all(['a', 'b'].map(hole)).then(([a, b]) => { stufen(stoffTex('a'), a, true); stufen(stoffTex('b'), b, false); return fertig = true; }).catch(e => { console.warn('Stoffstapel nicht geladen, Figuren bleiben ohne Muster:', e.message); return false; });
}

// ---------- Datei lesen: zlib, Kopf, 48 Ebenen mit Zeilenfilter ----------
async function hole(reihe) {
  const r = await fetch(new URL(`../../../assets/stoffe/stoffe-${reihe}.bin`, import.meta.url)); if (!r.ok) throw new Error(`stoffe-${reihe}.bin: ${r.status}`);
  const d = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), P = S * S, o = new Uint8Array(P * 4 * N);
  if (d.length !== 64 + P * 4 * N || String.fromCharCode(...d.subarray(0, 4)) !== 'MKST' || d[4] !== 1 || String.fromCharCode(d[5]) !== reihe.toUpperCase() || d[6] !== 8 || d[7] !== N) throw new Error(`stoffe-${reihe}.bin passt nicht zum Lader`);
  for (let e = 0; e < N * 4; e++) { const f = d[8 + e], q = 64 + e * P, z = (e >> 2) * P * 4 + (e & 3); for (let i = 0; i < P; i++) o[z + i * 4] = d[q + i] + (f === 1 ? (i % S ? o[z + i * 4 - 4] : 0) : f === 2 ? (i >= S ? o[z + (i - S) * 4] : 0) : 0); }
  return o;
}

// ---------- Verkleinerungsstufen ----------
// Reihe a: Einheitsnormalen mitteln, ohne neu zu normieren. Wie viel kürzer das Mittel ist, sagt, wie rau die Fläche darunter war (nach Toksvig). Das geht in die Rauheit, sonst glitzert das Geflecht aus der Ferne wie Glas.
// ZUSCHLAG begrenzt diesen Aufschlag (auf Rauheit hoch vier) je Lage: ungebremst wird die Kette fern so matt wie Wolle, das Leder so matt wie Haut
const ZUSCHLAG = STOFFWERTE.map(() => 0.5); ZUSCHLAG[LAGE.GEFLECHT] = 0.04; ZUSCHLAG[LAGE.LEDER] = 0.01;
// Beim Leder tragen die blanken Stellen den Glanz: hier wird Rauheit hoch minus vier gemittelt (so hoch steht der Glanzpunkt), sonst verschwinden sie im Mittel mit den matten Falten
const BLANK = LAGE.LEDER * 4;
// Von den Ringen sieht man fern die Scheitel, nicht die Löcher: in Reihe b zählen helle Texel dieser Lage mehr, sonst mitteln sich Rost und Tiefe voll in Helligkeit und Metall
const SCHEITEL = LAGE.GEFLECHT;
// Reihen, die in der Verkleinerung nahe an der Auflösung liegen, flimmern aus der Spielkamera: die Nahtbahnen im Stepp (quer 32 Texel) und die Ringreihen im Geflecht (längs 16 Texel, zwei Reihen).
// Sie gehen deshalb je Stufe weiter in das Mittel über genau eine Wiederholung über. Die Wolken und Flecken im Stoff bleiben stehen
const RUHE = { [LAGE.STEPP]: { weite: 32, quer: true, je: [0, 0, 0.35, 0.7, 0.93] }, [LAGE.GEFLECHT]: { weite: 16, quer: false, je: [0, 0.2, 0.75, 0.6] } }, EINS = [1, 1, 1, 1];
function beruhige(w, l, k, s) { // w: vier Werte je Texel, alle Lagen. Gibt die eine Lage gedämpft zurück
  const { weite, quer, je } = RUHE[l], n = weite >> s, q = je[s], z0 = l * k * k, o = new Float32Array(k * k * 4), hol = (x, y, c) => w[(z0 + (y + k) % k * k + (x + k) % k) * 4 + c];
  for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) for (let c = 0; c < 4; c++) { const nach = j => quer ? hol(x + j, y, c) : hol(x, y + j, c); let m = (nach(n / 2) + nach(-n / 2)) / 2; for (let j = 1 - n / 2; j < n / 2; j++) m += nach(j); o[(y * k + x) * 4 + c] = nach(0) * (1 - q) + m / n * q; }
  return o;
}
function stufen(t, d, normalen) {
  const M = t.mipmaps; M[0].data.set(d); let v = new Float32Array(S * S * N * 4), K = S; // Höhe steckt bei Reihe a nicht in v: vier Werte sind Normale xyz und Rauheit, die Höhe läuft in h mit
  let h = normalen ? new Float32Array(S * S * N) : null;
  for (let i = 0; i < v.length; i += 4) if (normalen) { const x = (d[i] - 128) / 127, y = (d[i + 1] - 128) / 127; v[i] = x; v[i + 1] = y; v[i + 2] = Math.sqrt(Math.max(0, 1 - x * x - y * y)); v[i + 3] = d[i + 3] / 255; if (i >= BLANK * S * S && i < (BLANK + 4) * S * S) v[i + 3] **= -4; h[i >> 2] = d[i + 2]; } else for (let k = 0; k < 4; k++) v[i + k] = d[i + k];
  for (let s = 1; s < STUFEN; s++) {
    const k = K >> 1, w = new Float32Array(k * k * N * 4), g = h && new Float32Array(k * k * N), o = M[s].data;
    for (let l = 0; l < N; l++) for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
      const z = ((l * k + y) * k + x) * 4, a = ((l * K + 2 * y) * K + 2 * x) * 4, b = a + K * 4, f = !normalen && l === SCHEITEL ? [a, a + 4, b, b + 4].map(i => v[i] ** 2 + 1) : EINS, sum = f[0] + f[1] + f[2] + f[3];
      for (let c = 0; c < 4; c++) w[z + c] = (v[a + c] * f[0] + v[a + 4 + c] * f[1] + v[b + c] * f[2] + v[b + 4 + c] * f[3]) / sum; if (normalen) g[z >> 2] = (h[a >> 2] + h[(a >> 2) + 1] + h[b >> 2] + h[(b >> 2) + 1]) / 4;
    }
    for (let l = 0; l < N; l++) { // schreiben: gerechnet wird mit w weiter, die Dämpfung der Reihen steht nur im Bild der Stufe
      const q = RUHE[l]?.je[s] ? beruhige(w, l, k, s) : w.subarray(l * k * k * 4, (l + 1) * k * k * 4), z0 = l * k * k * 4;
      for (let i = 0; i < q.length; i += 4) {
        const z = z0 + i; if (!normalen) { for (let c = 0; c < 4; c++) o[z + c] = Math.round(q[i + c]); continue; }
        const len = Math.hypot(q[i], q[i + 1], q[i + 2]), glatt = (1 - len) / len;
        o[z] = 128 + Math.round(q[i] / len * 127); o[z + 1] = 128 + Math.round(q[i + 1] / len * 127); o[z + 2] = Math.round(g[z >> 2]); o[z + 3] = Math.round(Math.min(1, ((l * 4 === BLANK ? 1 / q[i + 3] : q[i + 3] ** 4) + Math.min(ZUSCHLAG[l], 2 * glatt)) ** 0.25) * 255);
      }
    }
    v = w; h = g; K = k;
  }
  t.needsUpdate = true;
}

// ---------- Abruf im Material ----------
// uvNode = Textur-uv (schon mal KACHEL), lageNode = Lage als Zahl. Nicht innerhalb von If rufen: Ableitungen brauchen gleichförmigen Ablauf.
// normale ist im Kameraraum fertig für normalNode. Der Rahmen kommt aus den Ableitungen von uvNode selbst, er stimmt also für jede uv, nicht nur für uv(). opt.staerke dehnt die Neigung, opt.stufe erzwingt eine Verkleinerungsstufe (Prüfseite)
export function stoffProbe(uvNode, lageNode, { staerke = 1, stufe = null } = {}) {
  const lage = float(lageNode).add(0.5).floor().toInt(), hol = r => { let t = texture(stoffTex(r), uvNode).depth(lage); if (stufe !== null) t = t.level(float(stufe)); return t; }, a = hol('a').toVar(), b = hol('b').toVar();
  const n = a.xy.mul(255 / 127).sub(128 / 127).toVar(), nz = sqrt(max(float(1).sub(dot(n, n)), 0.05)), px = dFdx(positionView).toConst(), py = dFdy(positionView), sx = dFdx(uvNode), sy = dFdy(uvNode), q1 = cross(py, normalView).toConst(), q0 = cross(normalView, px).toConst(), T = q1.mul(sx.x).add(q0.mul(sy.x)).toVar(), B = q1.mul(sx.y).add(q0.mul(sy.y)).toVar(), mass = faceDirection.div(sqrt(max(max(dot(T, T), dot(B, B)), 1e-20)));
  return { normale: normalize(T.mul(n.x).add(B.mul(n.y)).mul(mass).mul(staerke).add(normalView.mul(nz))), hoehe: a.z, rauheit: a.w, hell: b.x.mul(2), maske: b.y, metall: b.z, neigung: vec3(n, nz), px, r1: q1, r2: q0 };
}

// Fernfassung ab Detailstufe 2: ohne Ableitungen, Tangentenrahmen und faceDirection (spart 6x dFdx/dFdy + Kreuzprodukte im Bildpunkt).
export function stoffProbeFern(uvNode, lageNode) {
  const lage = float(lageNode).add(0.5).floor().toInt(), a = texture(stoffTex('a'), uvNode).depth(lage).toVar(), b = texture(stoffTex('b'), uvNode).depth(lage).toVar();
  return { normale: normalView, hoehe: a.z, rauheit: a.w, hell: b.x.mul(2), maske: b.y, metall: b.z };
}
