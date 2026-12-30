// Feldfruechte mit Wuchsstufen. Stufe 0 = frisch bestellt (beim Apfelbaum: abgeerntet), letzte Stufe = erntereif.
// folge: Stufen in der Reihenfolge des Wachsens, wenn dazwischen feinere liegen, die letzte ist reif. jung: dieselbe beim allerersten Aufwachsen. hoehe: so hoch ist jede Stufe, dazwischen wird die Pflanze gestreckt (js/render/feldbild.js)
// CROPS[art] = { stages, variants, dx, dz, jitter, turn, make(m, stufe, variante) }: eine Pflanze steht im Ursprung.
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { hash2 } from '../../core/rng.js';
import { V, face, stem, spindle, ball } from './goods.js';

const PI = Math.PI;
// Wind: nur was hoch oben haengt, bewegt sich
const wave = (h, k = 0.3) => p => k * Math.min(1, Math.max(0, p.y / h)) ** 1.5;

// Blatt aus zwei Knicken, beidseitig: Ansatz am Stiel, breite Mitte, Spitze. a = Richtung, l = Laenge, w = Breite, y0/y1/y2 = Hoehen
function leaf(m, x, z, a, l, w, y0, y1, y2, o) {
  const c = Math.cos(a), s = Math.sin(a), Q = (r, q, y) => V(x + c * r - s * q, y, z + s * r + c * q), A = Q(l * 0.1, 0, y0), L = Q(l * 0.6, w / 2, y1), R = Q(l * 0.6, -w / 2, y1), T = Q(l, 0, y2), M = Q(l * 0.62, 0, y1 - w * 0.12);
  for (const t of [[A, M, L], [A, R, M], [L, M, T], [M, R, T]]) { face(m, t, o); face(m, [...t].reverse(), o); }
}
// Laubbausch in zwei Toenen: unten schattig, oben im Licht
const tuft = (m, x, y, z, r, c, o = {}) => rund(m, x, y, z, r, { c, lay: LAY.LEAF, nu: 6, nv: 4, noise: 0.24, sq: 0.9, ...o });

// In der Übersicht bleibt jeder Bausch und jede Frucht am selben Ort. Bei weniger
// Ringen die eingezogene Silhouette ausgleichen, ohne die Höhe mitzustrecken.
function rund(m, x, y, z, r, o) {
  if (!m.fern) return m.blob(x, y, z, r, o);
  const laub = o.lay === LAY.LEAF, krone = laub && r > 0.3;
  const nu = krone ? 6 : laub ? 5 : 4, nv = krone ? 4 : laub ? 3 : 2;
  const k = krone ? 1.04 : laub ? 1.12 : 1.17;
  return m.blob(x, y, z, r * k, { ...o, nu, nv, sq: (o.sq || 1) / k });
}

export const CROPS = alsBau({
  // Kraut: Reihen dicker Koepfe. Nach der Ernte: rest = die äusseren Blätter bleiben auf dem Beet, kopf = der abgeschnittene Kopf, wie er in der Hand und am Boden liegt (harvest.js, figures/props.js)
  cabbage: { stages: 4, rest: 4, kopf: 5, variants: 3, dx: 0.5, dz: 0.49, jitter: 0.03, turn: true, make(m, stage, v = 0) {
    const ao = p => 0.6 + 0.4 * Math.min(1, p.y / 0.14), k = 1.02 + 0.1 * v, a0 = v * 1.1, dark = lin('#4f9a34'), mid = lin('#74bb42'), pale = lin('#b9ea78'); m.groundAO = false; m.move(0, 0.055, 0); // auf der Dammkrone
    if (stage === 4) { for (let i = 0; i < 6; i++) leaf(m, 0, 0, a0 + i * PI / 3 + (i % 2 ? 0.2 : 0), (0.20 + 0.04 * (i % 3)) * k, 0.18, 0.01, 0.035 + 0.02 * (i % 2), 0.03 + 0.03 * (i % 3), { c: i % 2 ? dark : mid, ao }); m.cyl(0, 0, 0, 0.026, 0.022, 0.055, 6, { c: lin('#c9d9a0') }); return; } // Strunk und Hüllblätter
    if (stage === 5) { m.move(0, -0.055, 0); m.blob(0, 0.095, 0, 0.108, { c: lin('#98d955'), nu: 8, nv: 5, noise: 0.06, sq: 0.9, ao }); for (let i = 0; i < 3; i++) leaf(m, 0, 0, a0 + 0.5 + i * 2.1, 0.10, 0.10, 0.085, 0.150, 0.155, { c: pale, ao }); return; }
    if (stage === 0) { for (let i = 0; i < 4; i++) leaf(m, 0, 0, a0 + i * 1.57, 0.12 * k, 0.085, 0.01, 0.045, 0.075, { c: lin(i % 2 ? '#a4da66' : '#8fcb55'), ao, up: 0.4 }); return; }
    if (stage === 1) { for (let i = 0; i < 6; i++) leaf(m, 0, 0, a0 + i * 1.047, (i % 2 ? 0.185 : 0.15) * k, 0.125, 0.01, i % 2 ? 0.06 : 0.09, i % 2 ? 0.08 : 0.14, { c: i % 2 ? mid : lin('#9bd25f'), ao, up: 0.3 }); return; }
    const big = stage === 3, n = big ? 7 : 6; for (let i = 0; i < n; i++) leaf(m, 0, 0, a0 + i * 2 * PI / n, (big ? 0.255 : 0.215) * k, big ? 0.2 : 0.16, 0.01, big ? 0.075 : 0.09, big ? 0.1 : 0.15, { c: i % 2 ? dark : mid, ao });
    if (big) { m.blob(0, 0.115, 0, 0.142 * k, { c: lin('#98d955'), nu: 8, nv: 5, noise: 0.06, sq: 0.86, ao }); for (let i = 0; i < 3; i++) leaf(m, 0, 0, a0 + 0.5 + i * 2.1, 0.13 * k, 0.12, 0.13, 0.205, 0.215, { c: pale, ao }); }
    else { m.blob(0, 0.09, 0, 0.085 * k, { c: lin('#9bd653'), nu: 6, nv: 4, noise: 0.1, ao, up: 0.3 }); }
  } },

  // Weizen: jeder Horst besteht aus zwei gezackten Halmkraenzen, auf deren Spitzen die Aehren sitzen
  // 4: grüne Ähren, 5: es wird gelb
  wheat: { stages: 6, folge: [0, 1, 4, 2, 5, 3], hoehe: [0.20, 0.45, 0.76, 0.82, 0.65, 0.79], variants: 3, dx: 0.555, dz: 0.54, jitter: 0.06, turn: true, make(m, stage, v = 0) {
    const R = (i, s) => hash2(i, v * 7 + Math.min(stage, 2), s); m.groundAO = false;
    if (stage < 2) { // Saat und junger Halm: einzelne Blaetter gleichmaessig ueber die Zelle, von weitem ein gruener Flaum
      const n = stage ? 17 : 14, h0 = stage ? 0.33 : 0.13, w = stage ? 0.042 : 0.034, c = (stage ? ['#6fa433', '#8cc443', '#a8d858'] : ['#8cc443', '#a4d653', '#bbe46c']).map(lin), sw = wave(0.36, 0.12);
      for (let i = 0; i < n; i++) { const a = i * 2.4 + v, r = 0.31 * Math.sqrt((i + 0.4) / n), x = Math.cos(a) * r, z = Math.sin(a) * r, h = h0 * (0.8 + 0.5 * R(i, 2)), b = a + (R(i, 3) - 0.5) * 2.6, dx = Math.cos(b), dz = Math.sin(b), y = h * 0.42 + 0.03, k = h * 0.36, A = V(x, 0, z), L = V(x - dz * w + dx * k * 0.2, y, z + dx * w + dz * k * 0.2), K = V(x + dz * w + dx * k * 0.2, y, z - dx * w + dz * k * 0.2), T = V(x + dx * k, h + 0.03, z + dz * k), o = { c: c[i % 3], ao: p => 0.7 + 0.3 * Math.min(1, p.y / h0), sway: sw, up: 0.55 };
        for (const t of [[A, K, L], [L, K, T]]) { face(m, t, o); face(m, [...t].reverse(), o); } }
      return;
    }
    const H = [0, 0, 0.56, 0.62, 0.46, 0.59][stage], [low, mid, tip] = { 2: ['#aeb03e', '#cdca50', '#ebe070'], 3: ['#c4932c', '#dcab38', '#f3c653'], 4: ['#7ea436', '#9dc24a', '#bcd766'], 5: ['#b9a235', '#d5bb44', '#efd462'] }[stage].map(lin), ao = p => 0.5 + 0.5 * Math.min(1, p.y / (H * 0.8)), sw = wave(H, 0.2), ears = [];
    const ring = (n, r0, r1, h1, h2, a0, c, s) => { const Q = (a, r, y) => V(Math.cos(a) * r, y, Math.sin(a) * r), o = { c, lay: LAY.THATCH, ao, sway: sw, up: 0.5 };
      for (let i = 0; i < n; i++) { const a = a0 + 2 * PI * i / n, b = a0 + 2 * PI * (i + 1) / n, e = (a + b) / 2 + (R(i, s) - 0.5) * 0.3, t = Q(e, r1 * (1.06 + 0.22 * R(i, s + 1)), h2 * (0.9 + 0.22 * R(i, s + 2))), A = Q(a, r1, h1), B = Q(b, r1, h1); face(m, [Q(b, r0, 0), Q(a, r0, 0), A, B], o); face(m, [B, A, t], { ...o, c: mid }); face(m, [A, B, t], { ...o, c: mid }); face(m, [V(0, h1 * 1.12, 0), B, A], { ...o, c: low, ao: 0.6 }); ears.push([t, e, i + s]); } };
    ring(9, 0.31, 0.27, H * 0.52, H * 0.94, v, low, 1); ring(5, 0.12, 0.13, H * 0.7, H * 1.08, v + 0.4, mid, 5);
    for (const [t, a, i] of ears) { const l = 0.17 + 0.05 * R(i, 9), b = [0, 0, 0.03, 0.075, 0.015, 0.05][stage]; spindle(m, t.x - Math.cos(a) * 0.012, t.y - 0.07, t.z - Math.sin(a) * 0.012, t.x + Math.cos(a) * b, t.y - 0.07 + l, t.z + Math.sin(a) * b, 0.037, 0.45, 3, { c: i % 3 ? tip : mid, ao, sway: sw, up: 0.35 }); }
  } },

  // Hopfen: hohe Stangen, an denen sich die Reben hinaufwinden; reif haengen helle Dolden heraus
  // 4: die Dolden sind abgezupft, die Ranke bleibt, 5 bis 7: neue wachsen und werden hell
  hops: { stages: 8, folge: [4, 5, 6, 7, 3], jung: [0, 1, 2, 4, 5, 6, 7, 3], leer: 4, variants: 3, dx: 1.12, dz: 0.94, jitter: 0.03, turn: true, make(m, stage, v = 0) {
    const H = 2.55 + 0.1 * v, R = (i, s) => hash2(i, v * 5 + 3, s), ao = p => 0.55 + 0.45 * Math.min(1, p.y / 0.9), sw = wave(H, 0.12), dark = lin('#4a8a2c'), mid = lin('#66a336'), lite = lin('#88be42'), cone = lin('#cfe06a'); m.groundAO = false;
    stem(m, 0, 0, 0, 0.02 * (v - 1), H, 0.015, 0.032, 0.02, 5, { c: lin('#9a7750'), skip: '', ao }); m.blob(0, 0.0, 0, 0.17, { half: true, sq: 0.45, nu: 7, nv: 2, c: P.dirt, lay: LAY.SOIL, ao: 0.8 });
    if (stage === 0) { for (let i = 0; i < 4; i++) leaf(m, 0, 0, i * 1.6 + v, 0.15, 0.09, 0.06, 0.13, 0.15, { c: lite, ao }); return; }
    const laub = Math.min(stage, 3), reif = [0, 0, 0, 1, 0, 0.42, 0.66, 0.85][stage], top = [0, 0.42, 0.86, 0.98][laub] * H, n = [0, 5, 8, 10][laub], fat = t => [0, 0.11, 0.145, 0.165, 0.150, 0.155, 0.158, 0.162][stage] * (0.86 + 0.36 * Math.sin(PI * (0.12 + 0.78 * t)));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = i * 2.2 + v, r = fat(t); rund(m, Math.cos(a) * r * 0.36, 0.17 + (top - 0.17) * t, Math.sin(a) * r * 0.36, r, { c: [dark, mid, lite][(i + v) % 3], lay: LAY.LEAF, nu: 7, nv: 4, noise: 0.2, sq: 1.5, ao, sway: sw }); }
    if (!reif) return; const gruen = { 5: ['#9ab944', '#8aac3e'], 6: ['#aecb52', '#9dbb48'], 7: ['#bfd55e', '#aac54e'] }[stage]?.map(lin) || [cone, lin('#b4cd52')];
    // Seitentriebe haengen oben ueber, Dolden sitzen in Buescheln aussen am Laub
    const dolde = (x, y, z, r) => rund(m, x, y, z, r * reif, { c: gruen[R(Math.round(y * 50), 7) > 0.35 ? 0 : 1], lay: LAY.PLAIN, nu: 4, nv: 3, noise: 0.08, sq: 1.6, ao, sway: sw });
    for (const a of [0.4 + v, 2.5 + v, 4.6 + v]) { const x = Math.cos(a), z = Math.sin(a); stem(m, x * 0.08, H * 0.94, z * 0.08, x * 0.27, H * 0.84, z * 0.27, 0.05, 0.03, 5, { c: mid, lay: LAY.LEAF, ao, sway: sw }); dolde(x * 0.28, H * 0.8, z * 0.28, 0.05); dolde(x * 0.25, H * 0.74, z * 0.25, 0.042); }
    for (let i = 0; i < 16; i++) { const t = 0.18 + 0.74 * (i + R(i, 1)) / 16, a = i * 2.4 + v * 0.7, r = fat(t) * 1.12; dolde(Math.cos(a) * r, 0.16 + (top - 0.16) * t - 0.03, Math.sin(a) * r, 0.04 + 0.012 * R(i, 2)); }
  } },

  // Rebstock am Pfahl; reif mit dunkelblauen Trauben und ersten goldenen Blaettern
  // 8: abgelesen, das Laub bleibt, 5: winzige Trauben, 6 und 7: sie färben sich
  grape: { stages: 9, folge: [8, 5, 2, 6, 7, 3], jung: [0, 1, 4, 8, 5, 2, 6, 7, 3], leer: 8, variants: 3, dx: 0.85, dz: 0.62, jitter: 0.03, turn: false, make(m, stage, v = 0) {
    const ao = p => 0.55 + 0.45 * Math.min(1, p.y / 0.5), bark = { c: lin('#6d5038'), lay: LAY.BARK, ao }, sw = wave(0.9, 0.08), dark = lin('#478330'), mid = lin('#68a33a'), lite = lin(stage === 3 ? '#b9bd45' : stage === 7 ? '#a3c046' : '#8dc348'); m.groundAO = false;
    m.box(0.03, 0, 0, 0.045, 0.98, 0.045, { c: lin('#b3946a'), lay: LAY.TIMBER, ao }); stem(m, -0.02, 0, 0.03, 0.03, 0.26, -0.02, 0.04, 0.032, 5, bark); stem(m, 0.03, 0.25, -0.02, -0.04, 0.5, 0.02, 0.032, 0.026, 5, bark);
    for (const s of [-1, 1]) stem(m, -0.03, 0.48, 0.02, s * 0.02, 0.6, s * 0.24, 0.022, 0.014, 4, { ...bark, skip: '' });
    if (stage === 0) { for (const s of [-1, 1]) for (const k of [0.1, 0.2]) leaf(m, 0, s * k, s * 1.2 + k * 9, 0.08, 0.05, 0.56, 0.61, 0.63, { c: lin('#a5cc62'), ao }); return; }
    const B = stage === 4 ? [[-0.02, 0.57, -0.18, 0.14], [0.02, 0.6, 0.18, 0.145], [-0.01, 0.76, -0.03, 0.14]] : stage === 1 ? [[0, 0.62, -0.17, 0.11], [0, 0.64, 0.17, 0.115], [0.02, 0.75, 0, 0.1]] : [[-0.02, 0.56, -0.19, 0.165], [0.02, 0.58, 0.19, 0.17], [-0.03, 0.76, -0.07, 0.17], [0.04, 0.8, 0.11, 0.15]];
    B.forEach(([x, y, z, r], i) => tuft(m, x, y, z, r, [dark, mid, lite, mid][(i + v) % 4], { ao, sway: sw }));
    if (stage !== 1 && stage !== 4 && stage !== 8) { const g = { 3: ['#5a2d73', '#74408e', '#4b2563'], 6: ['#a08a6c', '#ab9a6a', '#8c7a62'], 7: ['#734a76', '#8a5a86', '#66406c'] }[stage] || ['#a4c25c', '#b7cf70', '#93b34e']; [[-0.17, 0.47, -0.13], [0.17, 0.45, -0.1], [-0.17, 0.48, 0.15], [0.17, 0.46, 0.2], [-0.15, 0.64, 0.03], [0.17, 0.66, 0.05]].forEach(([x, y, z], i) => { const k = [0, 0, 0.7, 1, 0, 0.42, 0.85, 0.95][stage]; rund(m, x, y, z, 0.066 * k, { c: lin(g[(i + v) % 3]), nu: 5, nv: 4, noise: 0.16, sq: 1.5, ao }); }); }
  } },

  // Apfelbaum: Stufe 0 abgeerntet, 1 Bluete, 2 kleine gruene Aepfel, 3 volle rote Ernte. halb: beim Pfluecken, jeder zweite Apfel ist schon weg
  // 5 bis 9: nach der Ernte wachsen neue, erst winzig und grün, dann gelb, dann rot
  apple: { stages: 10, folge: [0, 5, 6, 7, 8, 9, 3], jung: [0, 1, 5, 6, 7, 8, 9, 3], leer: 0, halb: 4, variants: 3, dx: 1.8, dz: 1.69, jitter: 0.07, turn: true, make(m, stage, v = 0) {
    const halb = stage === 4; if (halb) stage = 3;
    const ao = p => 0.5 + 0.5 * Math.min(1, Math.max(0, (p.y - 0.35) / 0.8)), bark = { c: lin('#76583e'), lay: LAY.BARK, ao: p => 0.6 + 0.4 * Math.min(1, p.y / 0.5) }, sw = wave(1.9, 0.06), R = (i, s) => hash2(i, v * 11 + 2, s); m.groundAO = false;
    const g = stage === 1 ? ['#6ba33a', '#83b84a', '#9fcb60'] : ['#48852a', '#5f9c36', '#7fb744'], lean = (v - 1) * 0.06;
    m.cyl(0, 0, 0, 0.12, 0.075, 0.2, 7, { ...bark, skip: 't' }); stem(m, 0, 0.18, 0, lean, 0.66, 0.02, 0.078, 0.062, 7, bark); for (const [a, l] of [[0.4, 0.34], [2.5, 0.36], [4.6, 0.3]]) stem(m, lean, 0.62, 0.02, lean + Math.cos(a + v) * l, 0.98, Math.sin(a + v) * l, 0.05, 0.03, 5, bark);
    const C = [[0, 1.42, 0, 0.42]]; for (let i = 0; i < 5; i++) { const a = i * 1.257 + v * 0.8, r = 0.33 + 0.05 * R(i, 1); C.push([Math.cos(a) * r, 1.06 + 0.14 * R(i, 2), Math.sin(a) * r * 0.86, 0.33 + 0.05 * R(i, 3)]); }
    C.forEach(([x, y, z, r], i) => rund(m, x + lean, y, z, r, { c: lin(i === 0 ? g[2] : g[(i + v) % 2]), lay: LAY.LEAF, nu: 8, nv: 6, noise: 0.17, sq: 0.86, ao, sway: sw }));
    if (stage === 0) return;
    // Bluete oder Fruechte sitzen auf der Kronenoberflaeche
    const neu = stage > 4, n = neu ? 28 : [0, 40, 18, 28][stage], wuchs = [0, 0, 0, 0, 0, 0.024, 0.038, 0.050, 0.060, 0.068][stage], farbe = { 5: ['#5f8f22', '#76a42c', '#558420'], 6: ['#6f9e28', '#86b034', '#648f24'], 7: ['#a3ae2c', '#b0aa2e', '#8fa02a'], 8: ['#c4862a', '#b8a02e', '#b5702a'], 9: ['#c04a22', '#c8702c', '#b63a22'] }[stage]; for (let i = 0, k = 0; i < 120 && k < n; i++) {
      const [cx, cy, cz, r] = C[i % 6], a = i * 2.4 + v, u = 0.95 - 1.45 * R(i, 4), q = Math.sqrt(Math.max(0, 1 - u * u)), x = cx + lean + Math.cos(a) * q * r, y = cy + u * r * 0.86, z = cz + Math.sin(a) * q * r;
      if (C.some(([ax, ay, az, ar], j) => j !== i % 6 && (x - ax - lean) ** 2 + ((y - ay) / 0.86) ** 2 + (z - az) ** 2 < (ar * 1.02) ** 2)) continue; k++; if (halb && k % 2) continue;
      if (stage === 1) rund(m, x, y, z, 0.062 + 0.03 * R(i, 5), { c: lin(['#fbeef0', '#f6d3dc', '#fffaf6'][k % 3]), nu: 5, nv: 3, noise: 0.25, lay: LAY.PLAIN, ao, sway: sw });
      else if (neu) rund(m, x, y - 0.02, z, wuchs, { nu: 5, nv: 3, noise: 0, c: lin(farbe[k % 3]), lay: LAY.PLAIN, ao, sway: sw });
      else rund(m, x, y - 0.02, z, stage === 2 ? 0.05 : 0.075, { nu: 5, nv: 3, noise: 0, c: lin(stage === 2 ? '#a9c94e' : ['#d0311f', '#dd4a2c', '#c4261f', '#e2a13a'][k % 7 === 6 ? 3 : k % 3]), lay: LAY.PLAIN, ao, sway: sw });
    }
    if (stage === 3) for (let i = 0; i < 4; i++) ball(m, Math.cos(i * 1.9 + v) * (0.3 + 0.12 * i), 0.035, Math.sin(i * 1.9 + v) * (0.3 + 0.08 * i), 0.05, lin(i % 2 ? '#c4302a' : '#d9892f')); // Fallobst
  } },
}, 1.15);

// Eigener Auftrag für denselben Werker und Modellvorrat. Keine zusätzlichen
// Feldarten im Katalog und keine Vorbestellung für unbenutzte Wuchsstufen.
for (const id of ['hops', 'grape', 'apple']) {
  const C = CROPS[id];
  C.fern = id + '-fern';
  Object.defineProperty(CROPS, C.fern, { value: {
    make(m, s, v) { m.fern = true; C.make(m, s, v); }
  } });
}

// Pflanzplaetze in einem Feld [x0, z0, x1, z1]: volle Reihen im Raster dx/dz, mittig, leicht verwackelt (dasselbe Raster wie in js/render/buildings.js). Liefert [x, z, ry].
export function plantCells(kind, [x0, z0, x1, z1], seed = 1) {
  const C = CROPS[kind], nx = Math.max(1, Math.floor((x1 - x0) / C.dx)), nz = Math.max(1, Math.floor((z1 - z0) / C.dz)), mx = x0 + (x1 - x0 - nx * C.dx) / 2, mz = z0 + (z1 - z0 - nz * C.dz) / 2, R = (i, j, s) => hash2(i, j, seed * 31 + s), out = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) out.push([mx + (i + 0.5) * C.dx + (R(i, j, 1) * 2 - 1) * C.jitter, mz + (j + 0.5) * C.dz + (R(i, j, 2) * 2 - 1) * C.jitter, C.turn ? R(i, j, 3) * 2 * PI : 0]);
  return out;
}
