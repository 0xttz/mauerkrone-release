// Einschläge: wo ein Geschoss wirklich auftrifft, was dabei passiert und was davon bleibt (Narben, Pfeile, Brocken, Krater).
// Fx.fly bewegt und zeichnet jedes Geschoss und fragt je Bild hier nach: bahn() sucht den Schnittpunkt mit der sichtbaren Fläche und löst den Einschlag aus. Fehlt der Baustein, gilt Fx.impact.
// Aufbau: 1. Strahl gegen Mauern, Bauten, Gerät  2. Narben im Mauerwerk  3. Pfeile  4. Baustein: Flug, Einschlag, Brocken, Ordnung
// Nur zwei eigene Zeichenaufrufe (Narben, Pfeile). Staub und Splitter liegen im Teilchentopf, Brocken und Steine in den Modellgruppen von Fx.
import { gestein, gesteinAn } from './sturm-farben.js';
import { hoch, skala } from './masse.js';
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, Loop, attribute, texture, varyingProperty, positionGeometry, positionLocal, positionWorld, positionView, normalLocal, cameraPosition, cameraViewMatrix, vec2, vec3, vec4, float, mix, smoothstep, step, clamp as tclamp, max as tmax, min as tmin, dot, cross, normalize, length, exp as texp, sin as tsin, cos as tcos, sqrt as tsqrt, log2, abs as tabs, select, distance, dFdx, dFdy } from '../../lib/three.tsl.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial } from './material.js';
import { U, cloudShadow } from './atmos.js';
import { FX, pull } from './fx.js';
import { LOS, losVon } from './salve.js';
import { modelInfo } from './buildings.js';
import { BLD } from '../data/buildings.js';
import { UNITS } from '../data/units.js';
import { stufe } from '../sim/bresche.js';
import { vnoise, fbm, worley } from '../core/noise.js';
import { hash2 } from '../core/rng.js';
import { clamp, lerp, smooth, TAU } from '../core/math.js';

const { sin, cos, abs, min, max, sqrt, hypot, floor, round, atan2, exp, PI } = Math, { T, C, ROCKS, WOODS, RISE, SPIN, ROT, GLOW, GY: GYF, PH: PHF, rnd, rs, rr, pick } = FX;
const W4 = [0, 0, 0, 0], DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0], IN = 0.1, WASSER = -0.35; // Richtungen wie rot 0..3, Mauerflucht wie in walls.js

// ---------- 1. Strahl gegen Mauern, Bauten, Gerät ----------
// Stoff je Texturebene: 0 geht durch (Tuch, Laub), 1 Stein, 2 Putz, 3 Holz, 4 Dach, 5 Eisen
const STOFF = new Uint8Array(32); for (const [v, L] of [[1, ['PLAIN', 'ASHLAR', 'RUBBLE', 'COBBLE', 'ROCK', 'BRICK', 'SOIL']], [2, ['PLASTER', 'GLOW']], [3, ['TIMBER', 'PLANKS', 'BARK', 'WICKER']], [4, ['TILE', 'SLATE', 'THATCH', 'SHINGLE', 'STRAW']], [5, ['METAL']]]) for (const k of L) STOFF[LAY[k]] = v;
// Dreiecke eines Modells, nach Spalten sortiert: ein Strahl prüft nur die Handvoll vor seiner Nase
class Netz {
  constructor(geo) {
    const p = this.p = geo.attributes.position.array, n = (p.length / 9) | 0, aux = geo.attributes.aux, L = this.lay = new Uint8Array(n), Z = 0.5; this.col = geo.attributes.color; this.marke = new Uint32Array(n); this.lauf = 0; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < p.length; i += 3) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 2] < z0) z0 = p[i + 2]; if (p[i + 2] > z1) z1 = p[i + 2]; } this.x0 = x0; this.z0 = z0; const nx = this.nx = max(1, Math.ceil((x1 - x0) / Z)), nz = this.nz = max(1, Math.ceil((z1 - z0) / Z)), von = this.von = new Uint32Array(nx * nz + 1);
    const je = f => { for (let t = 0; t < n; t++) { if (!STOFF[L[t]]) continue; const o = t * 9, a = p[o], b = p[o + 3], c = p[o + 6], d = p[o + 2], e = p[o + 5], g = p[o + 8], i0 = max(0, floor((min(a, b, c) - x0) / Z)), i1 = min(nx - 1, floor((max(a, b, c) - x0) / Z)), j0 = max(0, floor((min(d, e, g) - z0) / Z)), j1 = min(nz - 1, floor((max(d, e, g) - z0) / Z)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i, t); } };
    for (let t = 0; t < n; t++) L[t] = min(31, round(aux.getX(t * 3))); je(c => { von[c + 1]++; }); for (let i = 0; i < nx * nz; i++) von[i + 1] += von[i]; const fuell = von.slice(), idx = this.idx = new Uint16Array(von[nx * nz]); je((c, t) => { idx[fuell[c]++] = t; });
  }
  // erste von vorn getroffene Fläche der Strecke a → b im Modellraum: { t 0..1, n [x,y,z], tri } oder null
  strahl(ax, ay, az, bx, by, bz) {
    const { p, nx, nz, von, idx, marke } = this, dx = bx - ax, dy = by - ay, dz = bz - az, f = ++this.lauf, i0 = max(0, floor((min(ax, bx) - this.x0) * 2)), i1 = min(nx - 1, floor((max(ax, bx) - this.x0) * 2)), j0 = max(0, floor((min(az, bz) - this.z0) * 2)), j1 = min(nz - 1, floor((max(az, bz) - this.z0) * 2)); let T0 = 1.0001, q = -1, Nx = 0, Ny = 0, Nz = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let c = j * nx + i, k = von[c]; k < von[c + 1]; k++) {
      const t = idx[k]; if (marke[t] === f) continue; marke[t] = f; const o = t * 9, x = p[o], y = p[o + 1], z = p[o + 2], ux = p[o + 3] - x, uy = p[o + 4] - y, uz = p[o + 5] - z, vx = p[o + 6] - x, vy = p[o + 7] - y, vz = p[o + 8] - z, mx = uy * vz - uz * vy, my = uz * vx - ux * vz, mz = ux * vy - uy * vx, det = -(dx * mx + dy * my + dz * mz); if (det < 1e-9) continue; // nur Vorderseiten
      const wx = ax - x, wy = ay - y, wz = az - z, s = (wx * mx + wy * my + wz * mz) / det; if (s < 0 || s >= T0) continue; const ex = wy * dz - wz * dy, ey = wz * dx - wx * dz, ez = wx * dy - wy * dx, u = (vx * ex + vy * ey + vz * ez) / det, v = -(ux * ex + uy * ey + uz * ez) / det; if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue; T0 = s; q = t; Nx = mx; Ny = my; Nz = mz;
    }
    if (q < 0) return null; const l = 1 / hypot(Nx, Ny, Nz); return { t: T0, n: [Nx * l, Ny * l, Nz * l], tri: q };
  }
  farbe(t) { const c = this.col, i = t * 3; return c ? [c.getX(i), c.getY(i), c.getZ(i)] : [0.5, 0.45, 0.4]; }
}
const NETZE = new Map(), netz = (key, geo) => { let n = NETZE.get(key); if (!n) NETZE.set(key, n = new Netz(geo)); return n; };
// Rundungen, damit Narben sich um den Turm legen: [x, z, Halbmesser] im Modellraum
const rund_ = b => { const L = RUND[b.t]; if (!L || !b.mass) return L || []; const [kx, , kz] = skala(b); return L.map(([x, z, r]) => [x * kx, z * kz, r * (kx + kz) / 2]); };
const RUND = { towerRd: [[0, 0, 1.66]], gate2: [[1.93, 1.35, 0.93], [-1.93, 1.35, 0.93]], towerGr: [[2.05, 2.05, 0.94], [-2.05, 2.05, 0.94], [-2.05, -2.05, 0.94], [2.05, -2.05, 0.94]] };
// Geschlossene Torflügel und Gatter sind bewegliche Teile und fehlen im Modell: [halbe Breite, Höhe, Lagen in z]
const TORE = { gate1: [0.5, 2.2, [1.02]], gate2: [0.95, 2.6, [0.72, -1.98]], gateWood: [0.5, 2.05, [0]] };
const GERAET = { mantlet: 'schirmwand', ram: 'widder', belfry: 'ebenhoch', catapult: 'mange', trebuchet: 'blide', firebolt: 'springolf', firecart: 'brandkarren' };

// ---------- 2. Narben im Mauerwerk ----------
// Je Muster zwei Bildebenen. A: Helligkeit, Bruchkante (hell) statt Kern (dunkel), Tiefe, Deckung. B: Normale, Verdeckung, Risse (eigener Maßstab, als Abstand gespeichert, damit sie auch groß scharf bleiben)
const NS = 128, NQ = 1.4, GROSS = 3, KLEIN = 2, DACH = 2, MUSTER = GROSS + KLEIN + DACH;
function narbenBilder() {
  const S = NS, n = MUSTER * 2, d = new Uint8Array(S * S * 4 * n), H = new Float32Array(S * S), M = new Uint8Array(S * S), D1 = new Float32Array(S * S), D0 = new Float32Array(S * S), px = 2 * NQ / S, W = 128, kern = new Float32Array(W * W * 3), E = new Float32Array(S * S);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 3, w = worley(x / W * 9 + 0.7 * vnoise(x / W * 6, y / W * 6, 617, 6), y / W * 9 + 0.7 * vnoise(x / W * 6, y / W * 6, 619, 6), 611, 9, 1), g = smooth(0.0, 0.24, w.f2 - w.f1); kern[o] = g; kern[o + 1] = w.id; kern[o + 2] = fbm(x / W * 12, y / W * 12, 2, 613, 12); } // Bruchstein: Fuge, Stein, Rauschen
  // Abstand zum Rand der Maske in Kraterhalbmessern, innen (von = 1) oder außen
  const abstand = (A, von) => { const D = 1.4142 * px; for (let i = 0; i < S * S; i++) A[i] = M[i] === von ? 9 : 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; if (!A[i]) continue; let v = A[i]; if (x) v = min(v, A[i - 1] + px); if (y) { v = min(v, A[i - S] + px); if (x) v = min(v, A[i - S - 1] + D); if (x < S - 1) v = min(v, A[i - S + 1] + D); } A[i] = v; } for (let y = S - 1; y >= 0; y--) for (let x = S - 1; x >= 0; x--) { const i = y * S + x; if (!A[i]) continue; let v = A[i]; if (x < S - 1) v = min(v, A[i + 1] + px); if (y < S - 1) { v = min(v, A[i + S] + px); if (x) v = min(v, A[i + S - 1] + D); if (x < S - 1) v = min(v, A[i + S + 1] + D); } A[i] = v; } };
  for (let m = 0; m < MUSTER; m++) {
    const sd = 700 + m * 31, dach = m >= GROSS + KLEIN, gross = m < GROSS, zh = dach ? 0.3 : 0.62, zw = dach ? 0.34 : 1.02, o0 = m * 2 * S * S * 4, kx = floor(hash2(m, 1, 5) * W), ky = floor(hash2(m, 2, 5) * W);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { // Umriss: unregelmäßige Schüssel, beim großen Krater dazu ganze Quader, die mit herausgebrochen sind
      const u = (x + 0.5) * px - NQ, v = (y + 0.5) * px - NQ, r = hypot(u, v), c = u / (r || 1), s = v / (r || 1), R = (gross ? 0.86 : 0.92) * (1 + 0.42 * (vnoise(c * 1.6 + 7, s * 1.6 + 7, sd) - 0.5) + 0.2 * (vnoise(c * 4.4 + 7, s * 4.4 + 7, sd + 1) - 0.5)); let in_ = r < R; const reihe = floor(v / zh + 0.5 * hash2(m, 3, 5)), a = u / zw + (reihe & 1) * 0.5 + 0.3 * hash2(m, reihe, 6), k = floor(a), qx = (k + 0.5 - (reihe & 1) * 0.5 - 0.3 * hash2(m, reihe, 6)) * zw, qy = (reihe + 0.5 - 0.5 * hash2(m, 3, 5)) * zh;
      if ((gross || dach) && !in_ && r < 1.26) in_ = hypot(qx * 0.92, qy) < (dach ? 0.94 : 0.8) + 0.26 * hash2(k, reihe, sd + 2) && (dach || abs((a - k) - 0.5) < 0.5 - 0.02); M[y * S + x] = in_ ? 1 : 0; }
    abstand(D1, 1); abstand(D0, 0);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, o = o0 + i * 4, u = (x + 0.5) * px - NQ, v = (y + 0.5) * px - NQ, r = hypot(u, v), e = D1[i], a = D0[i], K = (((y + ky) % W) * W + (x + kx) % W) * 3, fuge = kern[K], stein = kern[K + 1], n3 = kern[K + 2]; let hell, bruch, tief, deck;
      if (!dach) { // Verblendung bricht steil weg, dahinter die Schüssel im Bruchsteinkern
        tief = e > 0 ? 0.34 * smooth(0, 0.075, e) + 0.66 * smooth(0.02, gross ? 0.72 : 0.62, e) ** 0.85 - (0.16 * fuge * (0.35 + stein) + 0.07 * (n3 - 0.5)) * smooth(0.08, 0.3, e) : 0; const splitter = a > 0 ? smooth(0.12, 0.02, a + 0.14 * (n3 - 0.5)) * smooth(0.46, 0.6, vnoise(u * 3.4 + 9, v * 3.4 + 9, sd + 3)) : 0;
        bruch = e > 0 ? smooth(0.12, 0.035, e + 0.13 * (vnoise(u * 5 + 9, v * 5 + 9, sd + 5) - 0.5)) : 1; hell = e > 0 ? lerp((0.58 + 0.62 * stein + 0.3 * (n3 - 0.5)) * (0.5 + 0.5 * fuge), 0.84 + 0.3 * n3, bruch) : 0.86 + 0.24 * n3; tief = max(tief, 0.045 * splitter); deck = e > 0 ? 0.35 + 0.65 * smooth(0, 0.03, e) : splitter * 0.8; }
      else { // Loch im Dach: Schwärze darunter, geknickte Latten und ein Sparren
        const lz = floor((v + 0.05 * m) / 0.42), latte = abs((v + 0.05 * m) / 0.42 - lz - 0.5 + 0.1 * (vnoise(u * 1.3 + 9, lz * 3 + 9, sd + 6) - 0.5)) < 0.105, spar = abs(((u + 0.31 + 0.05 * v) / 0.92 % 1 + 1) % 1 - 0.5) < 0.085, rest = hash2(lz, u < 0 ? 1 : 2, sd + 4), fr = 0.07 * (vnoise(u * 17 + 40, v * 17 + 40, sd + 7) - 0.5), steht = latte && e + fr < 0.09 + 0.5 * rest, sp = spar && e + 2 * fr < 0.2 + 0.36 * hash2(v < 0 ? 1 : 2, m, 5);
        tief = e > 0 ? (steht ? 0.16 : sp ? 0.34 : 0.4 + 0.6 * smooth(0, 0.3, e)) * smooth(0, 0.05, e) : 0; bruch = e > 0 ? (steht || sp ? 1 : smooth(0.06, 0.01, e)) : 0; hell = steht ? 0.8 + 0.3 * n3 : sp ? 0.52 + 0.2 * n3 : 0.5 + 0.6 * n3; deck = e > 0 ? smooth(0, 0.025, e) : 0; }
      H[i] = clamp(tief, 0, 1); d[o] = clamp(hell * 0.72, 0, 1) * 255; d[o + 1] = clamp(bruch, 0, 1) * 255; d[o + 2] = H[i] * 255; d[o + 3] = clamp(deck, 0, 1) * 255 * (max(abs(u), abs(v)) > NQ - px * 1.5 ? 0 : 1);
    }
    // Risse: fünf (Blide) oder vier Strahlen, die im Zickzack auslaufen, mit einem Seitenast. Maßstab: halbe Kantenlänge der Narbe
    const Z = [], nr = gross ? 5 : 4; if (!dach) for (let j = 0; j < nr; j++) { let a = TAU * (j + 0.25 + 0.5 * hash2(j, m, 11)) / nr, x = cos(a) * 0.12, y = sin(a) * 0.12; const L = (gross ? 0.68 : 0.62) + 0.3 * hash2(j, m, 12), k = 6; for (let i = 0; i < k; i++) { const b = a + 1.15 * (hash2(i, j + m * 9, 13) - 0.5), l = (L - 0.12) / k, X = x + cos(b) * l, Y = y + sin(b) * l, w0 = 0.046 * (1 - i / k) ** 1.15 + 0.005, w1 = 0.046 * (1 - (i + 1) / k) ** 1.15 + 0.004; Z.push([x, y, X, Y, w0, w1]); if (i === 2 + (j & 1) && hash2(j, m, 15) > 0.45) { const e = b + (hash2(j, m, 14) > 0.5 ? 0.9 : -0.9); Z.push([X, Y, X + cos(e) * l * 1.3, Y + sin(e) * l * 1.3, w1 * 0.8, 0.003]); } x = X; y = Y; } }
    E.fill(9); for (const q of Z) { const ax = q[2] - q[0], ay = q[3] - q[1], ll = ax * ax + ay * ay, i0 = max(0, floor((min(q[0], q[2]) + 0.86) / 2 * S)), i1 = min(S - 1, Math.ceil((max(q[0], q[2]) + 1.14) / 2 * S)), j0 = max(0, floor((min(q[1], q[3]) + 0.86) / 2 * S)), j1 = min(S - 1, Math.ceil((max(q[1], q[3]) + 1.14) / 2 * S)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = (i + 0.5) / S * 2 - 1 - q[0], v = (j + 0.5) / S * 2 - 1 - q[1], t = clamp((u * ax + v * ay) / ll, 0, 1), D = hypot(u - ax * t, v - ay * t) - lerp(q[4], q[5], t), o = j * S + i; if (D < E[o]) E[o] = D; } }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, o = o0 + (S * S + i) * 4, k = 0.5 / px * (dach ? 0.5 : 0.62), gx = (H[y * S + min(S - 1, x + 1)] - H[y * S + max(0, x - 1)]) * k, gy = (H[min(S - 1, y + 1) * S + x] - H[max(0, y - 1) * S + x]) * k, l = 1 / hypot(gx, gy, 1), e = E[i];
      d[o] = 127.5 + gx * l * 127; d[o + 1] = 127.5 + gy * l * 127; d[o + 2] = (1 - 0.72 * H[i]) * 255; d[o + 3] = clamp(0.5 - e * 5, 0, 1) * 255;
    }
  }
  const t = new THREE.DataArrayTexture(d, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
let _bilder = null; const bilder = () => (_bilder ||= narbenBilder());

// Eine Narbe ist ein Blatt vor der Wand, in dem jeder Bildpunkt den Blickstrahl bis in den Krater verfolgt: echte Tiefe ohne ein Loch im Mauermodell
const KERN = lin('#a08f76'), HELL = lin('#ece2cc'), RISS = lin('#40382f'), DUNST = lin('#17120e'), LATTE = lin('#c39c66');
const ZIEGEL = new Set(['orden', 'danzig']), ZIEGELROT = [0.83, 0.43, 0.38], EINS = [1, 1, 1]; // Backstein: Kern und Bruchkante in der Farbe der Wand
function narbenStoff(zeit) {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false }), a0 = attribute('nR0', 'vec4'), a1 = attribute('nR1', 'vec4'), a2 = attribute('nR2', 'vec4'), G = attribute('nG', 'vec4'), I = attribute('nI', 'vec4'), K = attribute('nK', 'vec4'), Z4 = attribute('nZ', 'vec4');
  const vP = varyingProperty('vec4', 'narbeP'), vE = varyingProperty('vec3', 'narbeE'), vS = varyingProperty('vec3', 'narbeS'), vX = varyingProperty('vec3', 'narbeX'), vY = varyingProperty('vec3', 'narbeY'), vZ = varyingProperty('vec3', 'narbeZ'), vA = varyingProperty('vec4', 'narbeA'), vF = varyingProperty('vec3', 'narbeF');
  m.positionNode = Fn(() => {
    const p = positionGeometry.xy, u = tclamp(p.x.mul(G.x), K.x, K.y).toVar(), v = tclamp(p.y.mul(G.x), K.z, K.w).toVar(), rund = G.w.abs().greaterThan(0.01), k = select(rund, G.w, float(1)), w = select(rund, u.mul(k), float(0)), lx = select(rund, tsin(w).div(k), u), lz = select(rund, tcos(w).sub(1).div(k), float(0)).add(0.012); // k < 0: Kehle einer geschwungenen Mauer
    const X0 = vec3(a0.x, a1.x, a2.x), Y0 = vec3(a0.y, a1.y, a2.y), Z0 = vec3(a0.z, a1.z, a2.z), X = X0.mul(tcos(w)).sub(Z0.mul(tsin(w))).toVar(), Z = Z0.mul(tcos(w)).add(X0.mul(tsin(w))).toVar(); // um den Turm gebogen
    const q = vec3(a0.w, a1.w, a2.w).add(X0.mul(lx)).add(Y0.mul(v)).add(Z0.mul(lz)).toVar(), e = cameraPosition.sub(q), s = normalize(U.sunDir), da = smoothstep(I.w, I.w.sub(2), zeit).mul(step(I.z, zeit));
    vP.assign(vec4(u, v, G.y, G.z)); vE.assign(vec3(dot(e, X), dot(e, Y0), dot(e, Z))); vS.assign(vec3(dot(s, X), dot(s, Y0), dot(s, Z))); vX.assign(X); vY.assign(Y0); vZ.assign(Z); vA.assign(vec4(I.x, I.y, G.x, da)); vF.assign(Z4.yzw); normalLocal.assign(Z);
    return select(da.greaterThan(0.002), q, vec3(0, -999, 0));
  })(); m.vertexNode = pull(positionView, Z4.x);
  const tex = bilder(), ebene = vA.x.mul(2).add(0.5).floor().toInt(), uvK = q => q.mul(vec2(vA.y.sign(), 1)).mul(0.5 / NQ).add(0.5), q0 = vP.xy.div(vP.z), uv0 = uvK(q0), lod = tclamp(log2(tmax(length(dFdx(uv0)), length(dFdy(uv0))).mul(NS)), 0, 4), hol = (q, b) => texture(tex, uvK(q)).depth(b ? ebene.add(1) : ebene).level(lod);
  const D = vP.w.div(vP.z), E = normalize(vE), quer = E.xy.div(tmax(E.z, 0.2)).mul(D); // seitlicher Versatz je Kratertiefe
  const strahl = Fn(() => { const s = float(0).toVar(); Loop(12, () => { s.addAssign(step(s, hol(q0.sub(quer.mul(s))).b.sub(0.004)).mul(1 / 12)); }); const v = tmax(s.sub(1 / 12), 0).toVar(); Loop(4, () => { const m = s.add(v).mul(0.5).toVar(), drin = step(m, hol(q0.sub(quer.mul(m))).b.sub(0.004)); v.assign(mix(v, m, drin)); s.assign(mix(m, s, drin)); }); return vec3(q0.sub(quer.mul(s)), s); })().toVar(); // zwölf Schritte bis hinter die Fläche, dann viermal halbiert: sonst zeigen tiefe Löcher Stufen
  const A = hol(strahl.xy).toVar(), B = hol(strahl.xy, 1).toVar(), dreh = vA.y.abs().sub(1).mul(TAU), rq = vP.xy.div(vA.z), rp = vec2(rq.x.mul(tcos(dreh)).sub(rq.y.mul(tsin(dreh))), rq.x.mul(tsin(dreh)).add(rq.y.mul(tcos(dreh)))), r = texture(tex, rp.mul(0.5).add(0.5)).depth(ebene.add(1)).a.mul(step(length(rq), 1)), riss = smoothstep(0.44, 0.6, r), holz = step(GROSS + KLEIN - 0.5, vA.x);
  // Schatten des Kraterrands auf der Schüssel: ein kurzer Marsch zur Sonne
  const licht = Fn(() => { const S = normalize(vS), l = S.xy.div(tmax(S.z, 0.14)).mul(D), h = float(0).toVar(); Loop(6, ({ i }) => { const k = float(i).add(1).div(6.5), t = strahl.z.mul(float(1).sub(k)); h.assign(tmax(h, t.sub(hol(strahl.xy.add(l.mul(strahl.z.sub(t)))).b))); }); return float(1).sub(smoothstep(0.02, 0.16, h)); })().toVar();
  const kern = mix(mix(vec3(...KERN).mul(0.74), vec3(...KERN).mul(0.26), smoothstep(0.2, 0.92, strahl.z)), vec3(...DUNST), holz), hell = mix(vec3(...HELL), vec3(...LATTE), holz), grund = mix(kern, hell, A.g).mul(A.r.mul(1.39)).mul(vF);
  m.colorNode = mix(vec3(...RISS).mul(0.6), grund, A.a); m.opacityNode = tmax(A.a, riss.mul(0.92)).mul(vA.w); m.roughnessNode = float(0.95); m.aoNode = mix(float(1), B.b, A.a);
  const n = B.rg.mul(2).sub(1).mul(A.a).mul(vec2(vA.y.sign(), 1)), nz = tsqrt(tmax(float(1).sub(dot(n, n)), 0.05)); m.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(vX).mul(n.x).add(normalize(vY).mul(n.y)).add(normalize(vZ).mul(nz)), 0)).xyz);
  m.receivedShadowNode = Fn(([sh]) => sh.mul(cloudShadow(positionWorld)).mul(mix(float(1), licht, A.a)))  ; return m;
}
const NK = 184, NW = 28, NMAX = 160, JE = 4; // Plätze (samt gerade verblassenden), Zahlen je Narbe, Obergrenze insgesamt und je Kachel
class Narben {
  constructor(root, zeit) {
    const g = this.geo = new THREE.InstancedBufferGeometry(), nx = 10, ny = 1, p = [], idx = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push(i / nx * 2 - 1, j / ny * 2 - 1, 0); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setIndex(idx); const d = this.d = new Float32Array(NK * NW), b = this.b = new THREE.InstancedInterleavedBuffer(d, NW, 1); b.setUsage(THREE.DynamicDrawUsage); ['nR0', 'nR1', 'nR2', 'nG', 'nI', 'nK', 'nZ'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = 0;
    const e = this.mesh = new THREE.Mesh(g, narbenStoff(zeit)); e.name = 'narben'; e.frustumCulled = false; e.matrixAutoUpdate = false; e.receiveShadow = true; e.renderOrder = 3; root.add(e); this.L = new Array(NK).fill(null); this.n = 0; this.neu = false;
  }
  // q: { k Schlüssel (Kachel oder Bau), r Kraterhalbmesser, h halbe Kante, tief, rund 1/Halbmesser, muster, spiegel, X, Y, Z, P (Rahmen als Felder), rand [u0, u1, v0, v1] }
  setz(q, t) {
    let i = this.L.indexOf(null); if (i < 0) return null; q.i = i; q.t0 = t; q.t1 = 1e9; this.L[i] = q; if (i >= this.n) this.n = i + 1; this.schreib(q); return q;
  }
  schreib(q) { const o = q.i * NW, d = this.d; for (let k = 0; k < 3; k++) { d[o + k * 4] = q.X[k]; d[o + k * 4 + 1] = q.Y[k]; d[o + k * 4 + 2] = q.Z[k]; d[o + k * 4 + 3] = q.P[k]; } d[o + 12] = q.h; d[o + 13] = q.r; d[o + 14] = q.tief; d[o + 15] = q.rund; d[o + 16] = q.muster; d[o + 17] = q.spiegel; d[o + 18] = q.t0 - 0.001; d[o + 19] = q.t1; for (let k = 0; k < 4; k++) d[o + 20 + k] = q.rand[k]; d[o + 24] = q.vor ?? 0.075; d.set(q.ziegel ? ZIEGELROT : EINS, o + 25); this.b.addUpdateRange(o, NW); this.neu = true; }
  weg(q, t, sek = 2) { if (q.t1 < 1e8) return; q.t1 = t + sek; this.schreib(q); }
  raum(t) { for (let i = 0; i < this.n; i++) { const q = this.L[i]; if (q && q.t1 < t) this.L[i] = null; } while (this.n && !this.L[this.n - 1]) this.n--; } // Verblasstes gibt seinen Platz frei
  fertig() { this.geo.instanceCount = this.n; if (this.neu) { this.neu = false; this.b.needsUpdate = true; } }
  *alle() { for (let i = 0; i < this.n; i++) { const q = this.L[i]; if (q && q.t1 > 1e8) yield q; } }
}

// ---------- 3. Pfeile, die stecken bleiben oder herumliegen ----------
// Nachzittern, Größe nach Kameraabstand und das Versinken am Ende rechnet die Grafikkarte. Hier entsteht nur beim Aufschlag eine Zeile
const GRAU = lin('#b5a78d'), PK = 640, PW = 20, PMAX = 600;
class Pfeile {
  constructor(root, zeit) {
    const m = new Mesher(), V = (x, y, z) => new THREE.Vector3(x, y, z); m.groundAO = false; m.seed = 3; m.beam(0, 0, -0.84, 0, 0, -0.06, 0.034, { c: lin('#8d7a5d'), noAO: true, open: true }); m.push(); m.move(0, 0, -0.07); m.rotX(PI / 2); m.cyl(0, 0, 0, 0.042, 0, 0.09, 4, { c: P.iron, lay: LAY.METAL, noAO: true, flat: true }); m.pop(); // Spitze im Ursprung, Flug nach +z
    for (let i = 0; i < 3; i++) { m.push(); m.rotZ(i * TAU / 3 + PI / 2); const a = V(0.012, 0, -0.82), b = V(0.068, 0, -0.84), c = V(0.052, 0, -0.75), e = V(0.012, 0, -0.71), o = { c: i ? GRAU : P.white, lay: LAY.CLOTH, noAO: true, team: i ? 0 : 1 }; m.quad(a, b, c, e, o); m.quad(b, a, e, c, o); m.pop(); }
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2, X = cos(a), Y = sin(a), o = { c: i ? GRAU : P.white, lay: LAY.CLOTH, noAO: true, team: i ? 0 : 1 }; m.quad(V(-Y * 0.02, X * 0.02, -0.82), V(X * 0.068 - Y * 0.008, Y * 0.068 + X * 0.008, -0.84), V(X * 0.068 + Y * 0.008, Y * 0.068 - X * 0.008, -0.84), V(Y * 0.02, -X * 0.02, -0.82), o); } // von hinten gesehen wäre eine Feder nur ein Strich: kleine helle Stirnflächen halten den Schaft in Schussrichtung sichtbar
    const src = m.toGeometry(), g = this.geo = new THREE.InstancedBufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); const d = this.d = new Float32Array(PK * PW), b = this.b = new THREE.InstancedInterleavedBuffer(d, PW, 1); b.setUsage(THREE.DynamicDrawUsage); for (const [k, s, o] of [['pA', 4, 0], ['pB', 4, 4], ['pC', 4, 8], ['iTeam', 3, 12], ['iState', 4, 16]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, s, o)); g.instanceCount = 0;
    const mat = makeBuildMaterial({ rows: true, mask: false, bump: 0.02 }); mat.positionNode = Fn(() => { // pA Spitze + Drehung um die Achse, pB Richtung + Beginn, pC Ende, Länge, Dicke, Zittern (0 = liegt)
      const A = attribute('pA', 'vec4'), B = attribute('pB', 'vec4'), Q = attribute('pC', 'vec4'), t = zeit.sub(B.w), ab = smoothstep(Q.x.sub(2.2), Q.x, zeit), weit = distance(cameraPosition, A.xyz).toVar();
      // Match the flying arrow at close range. Limit the white fletching once it lands.
      const size = FX.ARROW_SIZE, spear = Q.y.greaterThan(1.2), arrow = Q.y.greaterThan(0.55).and(Q.y.lessThan(1));
      const zk = tclamp(weit.sub(20).div(70).add(0.56), select(arrow, float(size.nearLength), float(0.56)), 1.3);
      const width = mix(select(spear, float(0.42), float(size.nearWidth)), float(0.924), tclamp(weit.sub(9).div(33), 0, 1));
      const zr = select(spear, select(weit.lessThan(42), width, tsqrt(zk)), tmin(width, size.stuckWidth));
      const v = normalize(B.xyz.add(vec3(0, tsin(t.mul(48)).mul(texp(t.mul(-8))).mul(Q.w), 0))).toVar(), h = normalize(select(tabs(v.y).greaterThan(0.98), vec3(1, 0, 0), vec3(v.z, 0.0001, v.x.negate()))), q = cross(v, h), c = tcos(A.w), s = tsin(A.w), rx = h.mul(c).add(q.mul(s)).toVar(), ry = cross(v, rx).toVar();
      const p = positionGeometry, n = normalLocal; normalLocal.assign(normalize(rx.mul(n.x).add(ry.mul(n.y)).add(v.mul(n.z)))); const tief = select(Q.w.greaterThan(0.001), v, vec3(0, -0.12, 0)); // Steckendes sinkt entlang des Schafts ein, Liegendes in den Boden
      return select(zeit.lessThan(Q.x).and(t.greaterThan(-0.01)), A.xyz.add(rx.mul(p.x.mul(Q.z).mul(zr))).add(ry.mul(p.y.mul(Q.z).mul(zr))).add(v.mul(p.z.mul(Q.y).mul(zk))).add(tief.mul(ab.mul(ab).mul(0.95))), vec3(0, -999, 0));
    })();
    const e = this.mesh = new THREE.Mesh(g, mat); e.name = 'pfeile'; e.frustumCulled = false; e.matrixAutoUpdate = false; e.receiveShadow = true; root.add(e); this.L = new Array(PK).fill(null); this.n = 0; this.leb = 0; this.vor = 0; this.neu = false; this.frei = []; for (let i = PK - 1; i >= 0; i--) this.frei.push(i); this.alt = [];
  }
  // o: { an Zugehörigkeit (Kachel, Bau- oder Gerätekennung), lang, dick, zit, tint, leben }. Bei voller Zahl versinkt der älteste zuerst
  setz(x, y, z, dx, dy, dz, roll, t, o) {
    if (this.leb >= PMAX || !this.frei.length) { while (this.alt.length) { const q = this.alt.shift(); if (q && this.L[q.i] === q && q.t1 > t + 2.3) { q.t1 = t + 2.2; this.d[q.i * PW + 8] = q.t1; this.melde(q.i); this.leb--; break; } } if (!this.frei.length) this.raum(t); if (!this.frei.length) return null; }
    const i = this.frei.pop(), q = { i, x, y, z, dx, dy, dz, t1: t + o.leben, an: o.an, art: o.art || 0 }, d = this.d, k = i * PW; this.L[i] = q; this.alt.push(q); this.leb++; if (i >= this.n) this.n = i + 1;
    d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = roll; d[k + 4] = dx; d[k + 5] = dy; d[k + 6] = dz; d[k + 7] = t; d[k + 8] = q.t1; d[k + 9] = o.lang ?? 1; d[k + 10] = o.dick ?? 1; d[k + 11] = o.zit ?? 0.13; d[k + 12] = o.tint[0]; d[k + 13] = o.tint[1]; d[k + 14] = o.tint[2]; d[k + 16] = 1; d[k + 17] = 0; d[k + 18] = 0; d[k + 19] = roll % 1; this.melde(i); return q;
  }
  lage(q, x, y, z, dx, dy, dz) { const k = q.i * PW, d = this.d; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 4] = dx; d[k + 5] = dy; d[k + 6] = dz; this.melde(q.i); }
  melde(i) { this.b.addUpdateRange(i * PW, PW); this.neu = true; }
  weg(q, t, sek = 1) { if (q.t1 <= t + 2.3) return; q.t1 = t + sek; this.d[q.i * PW + 8] = q.t1; this.melde(q.i); this.leb--; }
  raum(t) { for (let i = 0; i < this.n; i++) { const q = this.L[i]; if (q && q.t1 < t) { this.L[i] = null; this.frei.push(i); } } while (this.n && !this.L[this.n - 1]) this.n--; let k = 0; for (let i = 0; i < this.n; i++) if (this.L[i] && this.L[i].t1 > t + 2.3) k++; this.leb = k; if (this.alt.length > PK * 2) this.alt = this.alt.filter(q => this.L[q.i] === q); }
  fertig() { this.geo.instanceCount = this.n; if (this.neu) { this.neu = false; this.b.needsUpdate = true; } }
}

// ---------- 4. Baustein ----------
// Zwei Gewichtsklassen, dazu der Steinhagel. v Wucht des Staubstrahls (Kacheln je s), ball Ballen darin, weit Schleier längs der Wand, split Splitter, brock Brocken, stoss Kamera, r Kraterhalbmesser, h halbe Narbe samt Rissen, hang wie lange der Staub steht
const WUCHT = {
  boulder: { k: 1, v: 13, ball: 22, weit: 12, fall: 8, split: 20, brock: 7, stoss: 0.28, r: 0.45, h: 1.42, hang: 2.7, stueck: 3, fontaene: 3, krater: 1.45, saeule: 3.5 },
  stone: { k: 0.48, v: 6.4, ball: 7, weit: 4, fall: 3, split: 9, brock: 3, stoss: 0.1, r: 0.225, h: 0.6, hang: 1.3, stueck: 2, fontaene: 1.5, krater: 0.75, saeule: 2 },
  rocks: { k: 0.22, v: 3.4, ball: 3, weit: 0, fall: 0, split: 3, brock: 0, stoss: 0.02, r: 0.1, h: 0.2, hang: 0.8, stueck: 1, fontaene: 0.55, krater: 0.26, saeule: 0.7 },
};
const KALK = lin('#d9cdb8'), KALKD = lin('#bcad93'), ERDE = lin('#6b563f'), ERDED = lin('#46382a'), GRAS = ['#6f8f35', '#86a544', '#557428'].map(lin), WEISS = [1, 1, 1], NEUTRAL = [0.86, 0.82, 0.74], FEDER = lin('#efe6d2'), V3 = new THREE.Vector3(), Q4 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), I4 = new THREE.Matrix4(), HOCH = new THREE.Vector3(0, 1, 0);
const STEINE = ['#8d877b', '#7f7a70', '#99907f'].map(lin);
const STEIN = { KALK, KALKD, HELL, ROCKS };
// Der Wurf bis zum Loslassen, mit denselben Maßen wie Blide, Mange und Turmmange in siege.js: { t Sekunden bis zum Loslassen, ort(k 0..1) → [Höhe, Weg nach vorn], r0 Größe des Steins in der Tasche }
const WURF = {
  trebuchet: { t: 0.022 * 16.5, r0: 0.19, ort: k => { const a = -0.935 + (PI / 2 + 0.42 + 0.935) * k ** 1.8, ty = 2.74 + sin(a) * 3, tz = -cos(a) * 3, al = -1.5 * PI * k ** 1.5; let y = ty + sin(al) * 1.2, z = tz + cos(al) * 1.2; if (y < 0.16) { y = 0.16; z = tz + sqrt(max(0, 1.44 - (ty - y) ** 2)); } return [y + 0.12, z]; } },
  catapult: { t: 0.013 * 7.8, r0: 0.145, ort: k => { const a = 0.1 + 1.52 * k * k; return [0.52 + sin(a) * 1.28 + cos(a) * 0.13, 0.16 - cos(a) * 1.28 + sin(a) * 0.13]; } },
  mangonel: { t: 0.013 * 9.5, r0: 0.09, ort: k => { const a = 0.16 + 1.46 * k * k; return [0.5 + sin(a) + cos(a) * 0.1, 0.02 - cos(a) + sin(a) * 0.1]; } },
};
const kn = (x, y, z) => { const l = 1 / (hypot(x, y, z) || 1); return [x * l, y * l, z * l]; };

export class Modul {
  constructor(c) {
    this.c = c; this.stage = c.stage; this.world = c.world; this.H = c.heightAt; this.fx = c.stage.fx; this.B = c.stage.buildings; const u = this.fx.u.t; this.narben = new Narben(c.root, u); this.pfeile = new Pfeile(c.root, u);
    this.lose = []; this.liegt = []; this.anTeil = new Map(); this.T = c.world.t; this.runde = 0; this.fx.treffer = this; this.alteNarben();
  }
  dispose() { if (this.fx?.treffer === this) this.fx.treffer = null; for (const q of [this.narben, this.pfeile]) { q.geo.dispose(); q.mesh.material.dispose(); } }

  // ---------- Ereignisse ----------
  event(e, w) {
    switch (e.k) {
      case 'proj': return this.wurf(e, w);
      case 'fx': if (e.id === 'oil') return this.pech(e); if (e.id === 'explosion') this.knall = { x: e.x, z: e.z, t: this.fx.t }; return e.id === 'stonehit' || e.id === 'rocks' || e.id === 'firehit' ? this.gemeldet(e.x, e.z) : false; // Einschlag eines eigenen Geschosses: hier schon gezeigt, die Bühne schweigt
      case 'wall': { const i = e.z * w.N + e.x, st = w.wk[i] ? stufe(w.whp[i] / (w.wallHp(i) || 1)) : 9; if (st > 1 || w.whp[i] >= w.wallHp(i) - 0.5) this.saubern(i, 0.3); if (st > 1) this.raender(i); if (!w.wk[i]) this.pfeileWeg(i); else this.kachelLeer(e.x, e.z, -9, w.top[i] - 0.3); break; }
      case 'mauertreffer': if (e.st < 2 && e.dmg > 30) this.stumpf(e, w); break;
      case 'mauerfall': this.saubern(e.i, 0.05); this.pfeileWeg(e.i); this.kachelLeer(e.x, e.z, this.H(e.x + 0.5, e.z + 0.5) + 0.8, 99); break;
      case 'baufall': case 'gone': this.saubern(-e.b.id, 0.05); this.pfeileWeg(-e.b.id); break;
      case 'built': { const b = w.bld(e.b); if (b) this.raeumen(b.x, b.z, b.x + b.w, b.z + b.d); break; }
      case 'terrain': this.raeumen(e.r[0], e.r[1], e.r[2] + 1, e.r[3] + 1, true); break;
    } return false;
  }
  // Neben einer aufgerissenen oder gefallenen Kachel dürfen Risse nicht in der Luft weiterlaufen
  raender(i) { const w = this.world, x = i % w.N, z = (i / w.N) | 0; for (const q of this.narben.alle()) if (q.wand && q.k !== i && abs(q.k % w.N - x) + abs(((q.k / w.N) | 0) - z) < 3) { q.rand = this.randMauer(q.wand, q.X, q.h); this.narben.schreib(q); } }
  saubern(k, sek) { for (const q of this.narben.alle()) if (q.k === k) this.narben.weg(q, this.fx.t, sek); }
  pfeileWeg(k) { const P = this.pfeile; for (let i = 0; i < P.n; i++) { const q = P.L[i]; if (q && q.an === k) P.weg(q, this.fx.t, 0.8); } }
  raeumen(x0, z0, x1, z1, nurHoehe) { const P = this.pfeile; for (let i = 0; i < P.n; i++) { const q = P.L[i]; if (q && !q.an && q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1 && (!nurHoehe || abs(this.H(q.x, q.z) - q.y) > 0.25)) P.weg(q, this.fx.t, 0.3); } this.liegt = this.liegt.filter(q => !(q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1 && (!nurHoehe || abs(this.H(q.x, q.z) - q.y) > 0.5))); }
  kachelLeer(x, z, y0, y1) { const P = this.pfeile, r = this.stage.walls?.linie?.has(z * this.world.N + x) ? 0.45 : 0, in_ = q => q.x > x - r && q.x < x + 1 + r && q.z > z - r && q.z < z + 1 + r && q.y > y0 && q.y < y1; for (let i = 0; i < P.n; i++) { const q = P.L[i]; if (q && !q.an && in_(q)) P.weg(q, this.fx.t, 0.3); } if (this.liegt.some(in_)) this.liegt = this.liegt.filter(q => !in_(q)); }
  gemeldet(x, z) { const f = this.fx, nah = (a, b, r) => (a - x) ** 2 + (b - z) ** 2 < r; for (const h of f.hits) if (f.t - h.t < 1 && nah(h.x, h.z, 9)) return true; for (const s of f.shots) if (s.S.splash && nah(s.x1, s.z1, 2)) return true; return false; }

  // ---------- Abschuss: Zugehörigkeit, Bogen über Hindernisse, Streuung der Fehlschüsse ----------
  wurf(e, w) {
    if (e.id === 'oil' || !this.fx) return false; const S = FX.SHOT[e.id] || FX.SHOT.arrow, L = w.shots, b = [...e.b], leicht = S.g === 'arrow' || S.g === 'spear', o = { takt: w.t, pl: -1, tg: 0, trifft: 0, fire: e.fire }; let q = null; for (let i = L.length - 1; i >= 0 && !q; i--) if (L[i].x === b[0] && L[i].z === b[2]) q = L[i];
    if (!q && e.hit === 'unit') { let l = 1; for (const t of w.near(b[0], b[2], 1)) { const d = hypot(t.x - b[0], t.z - b[2]); if (d < l) { l = d; o.tg = t.id; o.trifft = 1; } } } // der Jäger schießt ohne Eintrag in w.shots (js/sim/jobs.js): Der Pfeil soll im Wild enden, nicht dahinter im Boden
    const down = e.a[1] > e.b[1], high = down ? e.a : e.b;
    const wall = (e.id === 'arrow' || e.id === 'javelin') && (down || e.hit === 'unit') && w.inside(high[0], high[2]) ? w.idx(high[0], high[2]) : -1;
    this.stage.walls?.ereignis?.(e); const a = e.a; b.splice(0, 3, ...e.b); // Leute und Mauer stehen im Bild neben dem Raster (mauer-wuchs.js)
    if (q) { o.pl = q.pl; o.tg = q.tg; o.trifft = q.hit; const t = q.tg && w.unit(q.tg), k = hash2(q.tg * 7 + w.t, floor(b[0] * 97), 31), j = hash2(q.tg + w.t * 3, floor(b[2] * 97), 33);
      if (leicht && t && UNITS[t.u]?.engine) { const s = sin(t.yaw), c = cos(t.yaw), qx = (k - 0.5) * 1.1, qy = (j - 0.45) * 0.9; b[0] = t.x + c * qx; b[2] = t.z - s * qx; b[1] = t.y + 0.7 + qy; } // über die ganze Schirmwand verteilt statt immer in dieselbe Bohle
      else if (leicht && t && !q.hit && t.up) { const dx = b[0] - a[0], dz = b[2] - a[2], l = hypot(dx, dz) || 1; if (k < 0.6) b[1] = t.y - 2.6 * j ** 1.6 + 0.1; else { const v = 1.2 + 5 * j; b[0] += dx / l * v; b[2] += dz / l * v; b[1] = w.hAt(b[0], b[2]); } } } // daneben heißt bei Zielen auf der Mauer: gegen die Wand oder darüber hinweg in den Hof
    if (!leicht) { const i = w.inside(b[0], b[2]) ? w.idx(b[0], b[2]) : 0, g = w.occ[i] && w.bld(w.occ[i]), dx = b[0] - a[0], dz = b[2] - a[2], l = hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, k = hash2(floor(b[0] * 97), w.t, 35); // Die Simulation meldet die Mitte von Kachel oder Turm. Gezeigt wird ein Punkt auf der Außenfläche, mal tief, mal hoch
      if (w.wk[i] && (o.pl < 0 || !w.friend(w.wown[i], o.pl))) { b[0] -= ux * 0.45; b[2] -= uz * 0.45; b[1] = lerp(this.H(b[0] - ux * 0.5, b[2] - uz * 0.5) + 0.55, w.top[i] - 0.2, 0.12 + 0.88 * k); } else if (g && hoch(g) && (o.pl < 0 || !w.friend(g.pl, o.pl))) { const R = min(g.w, g.d) / 2, s = clamp((b[0] - g.cx) * uz - (b[2] - g.cz) * ux, -R * 0.6, R * 0.6); b[0] = g.cx - ux * R * 0.8 + uz * s; b[2] = g.cz - uz * R * 0.8 - ux * s; b[1] = g.y + hoch(g) * (0.22 + 0.7 * k); } }
    const G = q && (w.unit(q.src) || w.bld(q.src)), O = G && WURF[G.u || G.t]; let start = a, dauer = e.t * 0.1; if (O && !leicht && dauer > O.t + 0.5) { const yaw = this.stage.mem.get(G.id)?.yaw ?? G.yaw ?? 0, [h, v] = O.ort(1), gx = G.x !== undefined && G.u ? G.x : G.cx, gz = G.u ? G.z : G.cz; start = [gx + sin(yaw) * v, G.y + h, gz + cos(yaw) * v]; o.los = { O, x: gx, y: G.y, z: gz, s: sin(yaw), c: cos(yaw) }; o.warte = O.t; dauer -= O.t; if (G.u) this.fx.later(O.t, () => this.abschuss(G)); }
    const d = hypot(b[0] - a[0], b[2] - a[2]), n = min(26, floor(d / 0.8)); let H = S.arc * d; for (let i = 1; i < n; i++) { const u = i / n, x = lerp(a[0], b[0], u), z = lerp(a[2], b[2], u); if (d * u < 1.4 || d * (1 - u) < (leicht ? 1.6 : 2.4) || !w.inside(x, z)) continue; const j = w.idx(x, z), g = w.occ[j] && w.bld(w.occ[j]), top = w.wk[j] ? w.top[j] + 1 : g ? g.y + (hoch(g) ? hoch(g) + 1 : BLD[g.t].walk === 'open' ? 0 : 2.6) : -9; if (top > 0) H = max(H, (top - lerp(a[1], b[1], u)) / (4 * u * (1 - u))); } o.arc = min(H, max(S.arc * d, d * (leicht ? 0.62 : 0.8))) / (d || 1); if (S.g === 'arrow' && dauer > 0.45) { o.arc *= 1 + 0.2 * rnd(); o.warte = q ? losVon(q.src, w.t) : LOS * rnd(); dauer -= o.warte; } // jeder Schütze lässt einen Augenblick früher oder später los und hält etwas höher: so wird aus der Salve eine Wolke
    // The obstacle samples skip the first and last tiles. Clear the parapet at
    // the drawn wall face without changing the endpoints or the flight time.
    if (wall >= 0 && w.wk[wall] > 1 && high[1] > w.top[wall] && d > 0.5) {
      const upper = down ? a : b, lower = down ? b : a, deck = w.top[wall];
      const edge = this.mauer(wall, lower[0], deck, lower[2], upper[0], deck, upper[2]);
      if (edge) {
        const u = edge.t - IN / d; // The parapet projects beyond the main wall.
        if (u > 0 && u < 1) {
          const lift = (deck + 0.48 - lerp(lower[1], upper[1], u)) / (4 * u * (1 - u));
          o.arc = max(o.arc, min(lift, 2) / d);
        }
      }
    }
    if (!leicht) o.team = STEINE[(e.b[0] * 7 + w.t) % 3 | 0]; // behauener Feldstein, grau statt kreideweiß
    if (q && leicht) { const p = w.pl[q.pl]; o.team = p && S.g === 'arrow' ? this.c.team(q.pl) : undefined; } this.fx.projectile(e.id, start, b, dauer, o); return true;
  }
  // Der Rückstoß fährt durchs Gestell in den Boden: Staub unter Rädern oder Schwellen, Späne aus den Fugen (die Bewegung dazu: RUECK in siege.js)
  abschuss(u) { const f = this.fx, gross = u.u === 'trebuchet', yaw = this.stage.mem.get(u.id)?.yaw ?? u.yaw, s = sin(yaw), c = cos(yaw), y = this.H(u.x, u.z); if (!f.sees(u.x, y, u.z, 4)) return; for (let i = 0; i < (gross ? 10 : 7); i++) { const q = i & 1 ? 1 : -1, lx = q * (gross ? 0.62 : 0.68), lz = gross ? rr(-1.8, 1.4) : i < 4 ? 0.76 : -0.5, x = u.x + lx * c + lz * s, z = u.z - lx * s + lz * c, o = f.p(T.dust, x, this.H(x, z) + 0.06, z, q * c * rr(0.4, 1.3) - s * rr(0.2, 0.9), rr(0.1, 0.4), -q * s * rr(0.4, 1.3) - c * rr(0.2, 0.9), rr(0.9, 1.6), 0.16, rr(0.5, 0.85), f.snowy(C.earth, 0.8), 0.3 * f.dry); f.F[o + RISE] = 0.05; } FX.bits(f, T.chip, u.x, y + (gross ? 2.6 : 1.3), u.z, 4, 1.6, 0.05, WOODS); }
  // Noch in Schleuder oder Löffel: der Stein wird mit herumgerissen, erst danach fliegt er
  vorher(s) { const L = s.o.los, k = clamp(1 + s.t / L.O.t, 0, 1); if (s.t < -L.O.t - 0.001 || s.v > L.O.t + 0.01 && k < 0.02) return; const [h, v] = L.O.ort(k), r = lerp(L.O.r0, s.S.r * s.k, k); this.fx.prop.kugel.put(M4.compose(P3.set(L.x + L.s * v, L.y + h, L.z + L.c * v), Q4.setFromAxisAngle(V3.set(L.c, 0, -L.s), k * 5 + s.roll), S3.set(r, r * 0.93, r)), s.tint); }
  zeit(s) { return (this.T - s.o.takt) * 0.1 - s.v; }

  // ---------- Flug: trifft das Geschoss in diesem Bild etwas? ----------
  // Aufruf aus Fx.fly. true = angekommen, das Geschoss verschwindet
  bahn(s, u, x, y, z, dx, dy, dz) {
    const S = s.S, rest = (1 - u) * s.d, leicht = S.g === 'arrow' || S.g === 'spear'; if (s.ax === undefined || rest > (leicht ? 2.6 : 3.6)) { s.ax = x; s.ay = y; s.az = z; return false; }
    const v = S.r ? S.r * s.k * 0.6 : 0, h = this.such(s, s.ax, s.ay, s.az, x + dx * v, y + dy * v, z + dz * v); s.ax = x; s.ay = y; s.az = z; const t = leicht && u >= 1 && (!h || h.art === 'boden') && s.o.trifft && this.world.unit(s.o.tg); // Bei steiler Bahn liegt der Boden schon im selben Bild hinter dem Ziel: Der Getroffene geht vor
    if (t && !UNITS[t.u]?.engine && hypot(t.x - x, t.z - z) < 1 && (h || abs(t.y + 0.5 - y) < 0.9)) { this.koerper(s, { x, y: h ? t.y + 0.4 : y, z, dx, dy, dz }, t); return true; }
    if (h) { h.dx = dx; h.dy = dy; h.dz = dz; this.schlag(s, h); return true; } if (u < 1) return false;
    return s.t > s.T + 2.5;
  }
  // Fahne hinter dem Geschoss, nach Weg statt nach Zeit gesetzt: Sie reißt weder bei schnellem Flug noch bei wenigen Bildern je Sekunde in Perlen auf.
  // Steine verlieren Staub und Mörtelkrümel, anfangs viel (sie kommen frisch aus Schale und Schleuder), dann nur noch einen Hauch. Brandgeschosse ziehen einen Rauchfaden, der im Wind auseinandergeht
  schweif(s, u, x, y, z) {
    const f = this.fx, F = f.F, S = s.S, feuer = S.fire || 0, vor = s.su ?? u; s.su = u; const du = u - vor; if (!(du > 0) || du > 0.3) return; const X = s.x1 - s.x0, Z = s.z1 - s.z0, dy = s.y1 - s.y0 + 4 * s.H * (1 - 2 * u), l = hypot(X, dy, Z), weg = l * du, r = S.r ? S.r * s.k : feuer, frisch = exp(-u * 8), e0 = f.eye, fern = hypot(x - e0.x, y - e0.y, z - e0.z), je = (feuer ? (feuer > 0.27 ? 0.26 : 0.55) : 0.18 + 0.28 * r) * (1 + max(0, fern - 30) / 90) / max(0.3, f.density); // Weg zwischen zwei Ballen
    for (s.weg = (s.weg ?? rnd() * je) + weg; s.weg >= je; s.weg -= je) {
      const k = min(du, (s.weg - je) / l), q = u - k, a = lerp(s.x0, s.x1, q), c = lerp(s.z0, s.z1, q), b = lerp(s.y0, s.y1, q) + 4 * s.H * q * (1 - q), n = rr(0.65, 1.4); let o;
      if (feuer) { o = f.p(T.soot, a + rs(0.03), b + 0.06, c + rs(0.03), X / s.T * 0.05, 0.12, Z / s.T * 0.05, rr(0.9, 1.7), (0.09 + 0.16 * feuer) * n, (0.24 + 0.75 * feuer) * n, C.sootL, 0.17 + 0.12 * min(1, feuer * 2)); F[o + RISE] = 0.22; }
      else { o = f.p(T.dust, a + rs(0.5) * r, b + rs(0.5) * r, c + rs(0.5) * r, X / s.T * 0.09 + rs(0.12), dy / s.T * 0.06, Z / s.T * 0.09 + rs(0.12), rr(0.55, 1.05) * (0.7 + 0.9 * frisch), (0.12 + 0.55 * r) * n, (0.18 + (1.05 + 0.5 * frisch) * r) * n, C.pale, (0.022 + 0.085 * frisch) * f.dry); F[o + RISE] = -0.12; if (rnd() < 0.30 * frisch && r > 0.15) { o = f.p(T.shard, a, b, c, X / s.T * 0.6 + rs(0.8), dy / s.T * 0.6 + rs(0.6), Z / s.T * 0.6 + rs(0.8), rr(0.5, 1), 0.022, 0.02, pick(ROCKS), 0.9); F[o + SPIN] = rs(16); } }
    }
  }
  such(s, ax, ay, az, bx, by, bz) {
    const w = this.world, o = s.o, M = this.stage.walls, n = max(1, Math.ceil(hypot(bx - ax, bz - az) / 0.45)); let best = null, li = -1, lb = 0;
    for (let k = 0; k <= n; k++) {
      const x = lerp(ax, bx, k / n), z = lerp(az, bz, k / n); if (!w.inside(x, z)) continue; const i = w.idx(x, z); if (i === li) continue; li = i; let h = null; if (M?.nahe?.[i]) for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) { const j = i + d + c * w.N; if (j === i || !w.wk[j] || !M.linie.has(j) || (o.pl >= 0 && w.friend(w.wown[j], o.pl))) continue; const g = this.mauer(j, ax, ay, az, bx, by, bz); if (g && (!best || g.t < best.t)) best = g; }
      if (w.wk[i]) { if (o.pl < 0 || !w.friend(w.wown[i], o.pl)) h = this.mauer(i, ax, ay, az, bx, by, bz); } else if (w.occ[i] && w.occ[i] !== lb) { lb = w.occ[i]; const b = w.bld(lb); if (b && (o.pl < 0 || b.pl < 0 || !w.friend(b.pl, o.pl))) h = this.bau(b, ax, ay, az, bx, by, bz); } if (h && (!best || h.t < best.t)) best = h;
    }
    for (const u of w._kasten) if (u.hp > 0 && !u.rm && GERAET[u.u] && (u.x - bx) ** 2 + (u.z - bz) ** 2 < 5 && (o.pl < 0 || w.foe(u.pl, o.pl))) { const h = this.geraet(u, ax, ay, az, bx, by, bz); if (h && (!best || h.t < best.t)) best = h; }
    const ga = ay - this.boden(ax, az), gb = by - this.boden(bx, bz); if (gb < 0) { const t = ga > 0 ? ga / (ga - gb) : 0; if (!best || t < best.t) { const x = lerp(ax, bx, t), z = lerp(az, bz, t), e = 0.3, h = this.H, i = w.inside(x, z) ? w.idx(x, z) : 0, nass = h(x, z) < -0.37 || w.moat[i] === 2; best = { art: 'boden', k: 0, t, x, y: this.boden(x, z), z, n: kn(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)), stoff: w.schutt[i] > 34 && (w.schuttK[i] & 3) === 2 ? 1 : 0, nass, T: this.boden(x, z) }; } } return best;
  }
  boden(x, z) { const w = this.world, h = this.H(x, z); return h < WASSER ? WASSER : w.inside(x, z) && w.moat[w.idx(x, z)] === 2 ? h - 0.42 : h; }
  // Worauf fällt ein Schatten, worauf bleibt etwas liegen? Wehrgang und Turmplatte zählen nur für das, was schon darüber ist: An der Wand Herabfallendes ist noch über derselben Kachel
  grund(x, z, y = 1e9) { const w = this.world; if (!w.inside(x, z)) return 0; const i = w.idx(x, z), j = this.stage.walls?.kachelBei?.(x, z, W4) ?? (w.wk[i] ? i : -1), b = w.occ[i] && w.bld(w.occ[i]), top = j >= 0 && w.wk[j] > 1 ? w.top[j] : b && hoch(b) && !(b.t === 'towerRd' && hypot(x - b.cx, z - b.cz) > 2.1) ? b.y + hoch(b) : -99; return y > top - 0.4 && top > -9 ? top : this.boden(x, z); }
  offen(i, d) { const w = this.world, N = w.N, x = i % N + DX[d], z = ((i / N) | 0) + DZ[d]; if (x < 0 || z < 0 || x >= N || z >= N) return true; const j = z * N + x, b = w.occ[j] && w.bld(w.occ[j]); return !(w.wk[i] === 1 ? w.wk[j] : w.wk[j] > 1) && !(b && (BLD[b.t].tower || BLD[b.t].gate)); }
  // Treppenkachel einer schrägen Mauer (schraege.js): Enden p und q, Mitte des gezeichneten Stücks, Richtung längs (von p nach q) und quer (zur Kerbe). Gerade Kachel: null
  schraeg(i) { const c = (this.stage?.walls?.dia?.[i] ?? 0) & 7; if (!c) return null; const p = c - 1, q = c & 3, Q = Math.SQRT1_2, N = this.world.N; return { p, q, nx: (DX[p] + DX[q]) * Q, nz: (DZ[p] + DZ[q]) * Q, lx: (DX[q] - DX[p]) * Q, lz: (DZ[q] - DZ[p]) * Q, mx: i % N + 0.5 + (DX[p] + DX[q]) / 4, mz: ((i / N) | 0) + 0.5 + (DZ[p] + DZ[q]) / 4 }; }
  // Dasselbe wie mauer(), im Rahmen des schrägen Stücks. Das Nachbarstück liegt in derselben Flucht, seine Stirn ist keine Wand: darum reicht der Quader längs über das Stück hinaus
  mauerSchraeg(i, S, ax, ay, az, bx, by, bz) {
    const w = this.world, k = w.wk[i], top = w.top[i], { nx, nz, lx, lz, mx, mz } = S, H = Math.SQRT1_2 / 2, D = k === 1 ? 0.09 : Math.SQRT1_2 - IN, weit = d => H + (this.stage.walls.dia[i + DX[d] + DZ[d] * w.N] & 7 ? 0.7 : 0.25), dx = bx - ax, dy = by - ay, dz = bz - az; let t0 = -1e9, t1 = 1, a = -1;
    for (const [p, v, lo, hi, q] of [[(ax - mx) * lx + (az - mz) * lz, dx * lx + dz * lz, -weit(S.p), weit(S.q), 0], [ay, dy, -99, top + (k === 1 ? -0.08 : k === 3 ? 0.34 : 0.2), 1], [(ax - mx) * nx + (az - mz) * nz, dx * nx + dz * nz, -D, D, 2]]) { if (abs(v) < 1e-9) { if (p < lo || p > hi) return null; continue; } let u = (lo - p) / v, e = (hi - p) / v; if (u > e) [u, e] = [e, u]; if (u > t0) { t0 = u; a = q; } t1 = min(t1, e); } if (t0 > t1 || a < 0 || t1 < 0) return null;
    t0 = max(t0, -2); const s = -Math.sign(a ? dx * nx + dz * nz : dx * lx + dz * lz) || 1, n = a === 1 ? [0, 1, 0] : a ? [nx * s, 0, nz * s] : [lx * s, 0, lz * s], Y = ay + dy * t0; return { art: 'mauer', k: i, t: t0, x: ax + dx * t0, y: Y, z: az + dz * t0, n, stoff: k === 1 ? 3 : 1, T: top, krone: Y > top - 0.5 && k > 1, wk: k, ziegel: k > 1 && ZIEGEL.has(w.pl[w.wown[i]]?.bauweise) };
  }
  // Mauerkachel als Quader in der Mauerflucht, oben mit halber Zinnenhöhe. Palisade: schmale Scheibe entlang ihres Zugs
  mauer(i, ax, ay, az, bx, by, bz) {
    const S = this.schraeg(i); if (S) return this.mauerSchraeg(i, S, ax, ay, az, bx, by, bz); const w = this.world, k = w.wk[i], x = i % w.N, z = (i / w.N) | 0, top = w.top[i], o = [0, 1, 2, 3].map(d => this.offen(i, d)); let x0 = x + (o[3] ? IN : 0), x1 = x + 1 - (o[1] ? IN : 0), z0 = z + (o[2] ? IN : 0), z1 = z + 1 - (o[0] ? IN : 0), T = top + (k === 3 ? 0.34 : 0.2);
    { const m = k === 1 ? top - 0.08 : T, g = this.stage.walls?.strahl?.(i, ax, ay, az, bx, by, bz, m, k === 1 ? 0.09 : 0.5 - IN); if (g !== undefined) { if (!g) return null; const Y = ay + (by - ay) * g.t; return { art: 'mauer', k: i, t: g.t, x: ax + (bx - ax) * g.t, y: Y, z: az + (bz - az) * g.t, n: g.n, v: g.v, rund: g.rund, stoff: k === 1 ? 3 : 1, T: top, krone: Y > top - 0.5 && k > 1, wk: k, ziegel: k > 1 && ZIEGEL.has(w.pl[w.wown[i]]?.bauweise) }; } } // geschwungener Zug: gegen die gezeichnete Wand
    if (k === 1) { const q = !o[1] || !o[3], l = !o[0] || !o[2]; if (q || !l) { z0 = z + 0.41; z1 = z + 0.59; } if (l && !q) { x0 = x + 0.41; x1 = x + 0.59; } T = top - 0.08; }
    const dx = bx - ax, dy = by - ay, dz = bz - az; let t0 = -1e9, t1 = 1, a = -1; for (const [p, v, lo, hi, q] of [[ax, dx, x0, x1, 0], [ay, dy, -99, T, 1], [az, dz, z0, z1, 2]]) { if (abs(v) < 1e-9) { if (p < lo || p > hi) return null; continue; } let u = (lo - p) / v, e = (hi - p) / v; if (u > e) [u, e] = [e, u]; if (u > t0) { t0 = u; a = q; } t1 = min(t1, e); } if (t0 > t1 || a < 0) return null;
    if (t0 < 0) { t0 = 0; a = abs(dx) > abs(dz) ? 0 : 2; } const n = a === 0 ? [-Math.sign(dx), 0, 0] : a === 1 ? [0, 1, 0] : [0, 0, -Math.sign(dz)], X = ax + dx * t0, Y = ay + dy * t0, Z = az + dz * t0; return { art: 'mauer', k: i, t: t0, x: X, y: Y, z: Z, n, stoff: k === 1 ? 3 : 1, T: top, krone: Y > top - 0.5 && k > 1, wk: k, ziegel: k > 1 && ZIEGEL.has(w.pl[w.wown[i]]?.bauweise) };
  }
  // Lage eines Baus als Matrix, samt Schieflage. null = er wird gerade nicht gezeichnet
  lage(b, M = M4) { const r = this.B.record(b), n = b.prog >= 1 && this.B.neigung ? this.B.neigung(b, r) : null; if (n === false) return null; if (n) return M.copy(n); const e = M.elements; e[0] = r.c; e[1] = 0; e[2] = -r.s; e[3] = 0; e[4] = 0; e[5] = r.sy; e[6] = 0; e[7] = 0; e[8] = r.s; e[9] = 0; e[10] = r.c; e[11] = 0; e[12] = b.cx; e[13] = b.y; e[14] = b.cz; e[15] = 1; return M; }
  bau(b, ax, ay, az, bx, by, bz) {
    const M = this.lage(b); if (!M) return null; I4.copy(M).invert(); const q = this.B.record(b).q, N = netz(q.key, q.geo), a = V3.set(ax, ay, az).applyMatrix4(I4), e = S3.set(bx, by, bz).applyMatrix4(I4), D = BLD[b.t], G = b.gate && !b.gate.br && b.gate.open < 0.45 && TORE[b.t]; let h = N.strahl(a.x, a.y, a.z, e.x, e.y, e.z), tor = 0; if (G) for (const z of G[2]) { const t = (z - a.z) / (e.z - a.z || 1e-9); if (t >= 0 && t <= (h ? h.t : 1) && abs(lerp(a.x, e.x, t)) < G[0] && lerp(a.y, e.y, t) < G[1]) { h = { t, n: [0, 0, a.z > z ? 1 : -1], tri: -1 }; tor = 1; } } if (!h) return null; const lx = lerp(a.x, e.x, h.t), ly = lerp(a.y, e.y, h.t), lz = lerp(a.z, e.z, h.t), stoff = tor ? 3 : STOFF[N.lay[h.tri]]; let n = h.n, rund = 0;
    for (const [cx, cz, r] of rund_(b)) { const ux = lx - cx, uz = lz - cz, l = hypot(ux, uz); if (abs(l - r) < 0.14 && ly < (hoch(b) || 9) - 0.95) { n = kn(ux, 0, uz); rund = 1 / r; } } if (!rund && stoff === 1 && abs(n[1]) < 0.35) n = abs(n[0]) > abs(n[2]) ? [Math.sign(n[0]), 0, 0] : [0, 0, Math.sign(n[2])]; // vorstehende Quader haben schräge Flanken, gemeint ist die Wand
    P3.set(...n).transformDirection(M); return { art: 'bau', k: -b.id, b, t: h.t, x: ax + (bx - ax) * h.t, y: ay + (by - ay) * h.t, z: az + (bz - az) * h.t, n: [P3.x, P3.y, P3.z], stoff, tor, ziegel: !tor && N.lay[h.tri] === LAY.BRICK, farbe: tor ? null : N.farbe(h.tri), rund, T: b.y + (hoch(b) || 99), krone: !!D.top && ly > hoch(b) - 0.95, /* ab den Kragsteinen */ lok: [lx, ly, lz, ...n] };
  }
  gerLage(u, M = M4) { const a = clamp(this.T - this.world.t, 0, 1), m = this.stage.mem.get(u.id), yaw = m ? m.yaw : u.yaw, c = cos(yaw), s = sin(yaw), e = M.elements, ruck = this.stage.siege?.regung?.get(u.id)?.z || 0; e[0] = c; e[1] = 0; e[2] = -s; e[3] = 0; e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0; e[8] = s; e[9] = 0; e[10] = c; e[11] = 0; e[12] = lerp(u.ox, u.x, a) + s * ruck; e[13] = lerp(u.oy, u.y, a); e[14] = lerp(u.oz, u.z, a) + c * ruck; e[15] = 1; return M; }
  geraet(u, ax, ay, az, bx, by, bz) {
    const g = this.stage.siege?.G?.get(GERAET[u.u]); if (!g) return null; const M = this.gerLage(u); I4.copy(M).invert(); const N = netz('geraet:' + u.u, g.src), a = V3.set(ax, ay, az).applyMatrix4(I4), e = S3.set(bx, by, bz).applyMatrix4(I4), h = N.strahl(a.x, a.y, a.z, e.x, e.y, e.z); if (!h) return null; P3.set(...h.n).transformDirection(M);
    return { art: 'geraet', k: 0, u, t: h.t, x: ax + (bx - ax) * h.t, y: ay + (by - ay) * h.t, z: az + (bz - az) * h.t, n: [P3.x, P3.y, P3.z], stoff: 3, farbe: N.farbe(h.tri), lok: [lerp(a.x, e.x, h.t), lerp(a.y, e.y, h.t), lerp(a.z, e.z, h.t)] };
  }

  // ---------- Einschlag ----------
  schlag(s, h) {
    const S = s.S, f = this.fx; if (S.splash) { f.hits.push({ x: h.x, z: h.z, t: f.t }); if (f.hits.length > 24) f.hits.shift(); } if (f.onHit) f.onHit(S.hit, h.x, h.y, h.z, h.art); if (S.g === 'arrow' || S.g === 'spear') return this.pfeil(s, h); if (S.hit === 'pitchfire') return this.feuer(s, h);
    // Auf Schutt splittert es wie an der Wand
    const W = WUCHT[S === FX.SHOT.boulder ? 'boulder' : S === FX.SHOT.stone ? 'stone' : 'rocks']; if (h.nass) return this.platsch(h, W); this.erschuettern(W.stoss, h); if (h.art === 'boden') { if (h.stoff !== 1) return this.acker(s, h, W); h.n = [0, 1, 0]; } if (h.stoff === 1 || h.stoff === 5) this.mauerwerk(s, h, W); else this.gebaelk(s, h, W);
  }
  // Das Beben der Kamera ist bei kleinen Werten nur ein Zittern. Damit sich ein Blidenstein nach Masse anfühlt, kommt ein kurzer Ruck in Schussrichtung dazu (Achtelsekunde hin, dann gedämpft zurück)
  erschuettern(a, h) { const S = this.stage, v = S.rig?.view; S.shake(a, h.x, h.z); if (a < 0.08 || !v || S.conf.shake === false || S.rig.reduced) return; const k = a * (1 - smooth(v.dist * 0.45, v.dist * 1.7, hypot(h.x - v.x, h.z - v.z))); if (k > (this.ruck?.a || 0) * exp(-(this.ruck?.t || 0) * 9)) this.ruck = { t: 0, a: k, x: h.dx || 0, y: -0.7, z: h.dz || 0 }; }
  rucke(dt, view, cam) { const q = this.ruck; if (!q || !cam || !dt) return; q.t += dt; if (q.t > 0.5) { this.ruck = null; return; } const k = q.a * q.a * view.dist * 0.062 * sin(q.t * 34) * exp(-q.t * 11); cam.position.x += q.x * k; cam.position.y += q.y * k; cam.position.z += q.z * k; cam.updateMatrixWorld(); }
  // Stein auf Stein. Bild 0: Kalkblitz, Krater, Stoß. Danach schießt der Staub die Normale entlang, bremst hart und sinkt; Splitter fliegen, Brocken poltern die Wand hinab
  mauerwerk(s, h, W) {
    const { KALK, KALKD, HELL, ROCKS } = this.gestein(h); // Backstein splittert rot, Erde fliegt braun
    const f = this.fx, F = f.F, { x, y, z } = h, k = W.k, [nx, ny, nz] = h.n, flach = abs(ny) > 0.9, X = flach ? [1, 0, 0] : kn(nz, 0, -nx), Y = flach ? [0, 0, 1] : [0, 1, 0], schnee = c => f.snowy(c, 0.15), ox = x + nx * 0.06, oy = y + ny * 0.06, oz = z + nz * 0.06; let q;
    const ball = f.sees(x, y, z, 4) ? W : { ...W, ball: 0, weit: 0, fall: 0, split: 0 }, nass = 0.4 + 0.6 * f.dry; // außerhalb des Bildes keine Teilchen, im Regen weniger Staub
    if (ball === W) q = f.p(T.kalk, x + nx * 0.2, y + ny * 0.2, z + nz * 0.2, 0, 0, 0, 0.06, 0.2 + 0.16 * k, 0.3 + 0.26 * k, WEISS, 0.36), F[q + ROT] = rnd() * TAU, F[q + GLOW] = 0.7 - 0.45 * U.night.value; // nachts ist heller Staub auch nur Staub
    for (let i = 0; i < ball.ball; i++) { const a = rnd() * TAU, b = sqrt(rnd()) * 0.5, v = W.v * (i / W.ball * 0.75 + 0.25) * rr(0.85, 1.15), dx = nx + (X[0] * cos(a) + Y[0] * sin(a)) * b, dy = ny + (X[1] * cos(a) + Y[1] * sin(a)) * b, dz = nz + (X[2] * cos(a) + Y[2] * sin(a)) * b; q = f.p(T.strahl, ox, oy, oz, dx * v, dy * v + 0.25, dz * v, rr(0.9, 1.7) * (0.65 + 0.6 * k), 0.1 + 0.12 * k, rr(0.38, 0.68) * (0.5 + 0.95 * k), schnee(rnd() < 0.5 ? KALK : KALKD), rr(0.28, 0.4) * nass); F[q + RISE] = -rr(0.15, 0.5); }
    for (let i = 0; i < ball.fall; i++) { q = f.p(T.strahl, x + nx * rr(0.15, 0.5) + X[0] * rs(0.45), y - rr(0, 0.35), z + nz * rr(0.15, 0.5) + X[2] * rs(0.45), nx * rr(0.8, 2.6) + X[0] * rs(1.6), rr(-1.5, 0.2), nz * rr(0.8, 2.6) + X[2] * rs(1.6), rr(1.5, 2.5) * (0.5 + 0.5 * k), 0.2 * k + 0.08, rr(0.75, 1.2) * (0.35 + 0.7 * k), schnee(KALKD), rr(0.24, 0.34) * nass); F[q + RISE] = -rr(0.7, 1.7); }
    for (let i = 0; i < ball.weit; i++) { const a = TAU * (i + rnd()) / W.weit, v = rr(4.4, 7) * (0.45 + 0.55 * k), c = cos(a) * v, e = sin(a) * v; q = f.p(T.strahl, ox, oy, oz, X[0] * c + Y[0] * e + nx * 0.7, X[1] * c + Y[1] * e + ny * 0.7, X[2] * c + Y[2] * e + nz * 0.7, rr(0.7, 1.2), 0.08 + 0.06 * k, rr(0.26, 0.42) * (0.55 + 0.6 * k), schnee(KALKD), rr(0.26, 0.4) * nass); F[q + RISE] = -rr(0.1, 0.35); }
    for (let i = 0; ball === W && i < round(3 + 4 * k); i++) { q = f.p(T.schleier, x + nx * rr(0.2, 1.3) * k + X[0] * rs(0.7) * k, y + rs(0.4) * k, z + nz * rr(0.2, 1.3) * k + X[2] * rs(0.7) * k, nx * rr(0.3, 1.2), rr(-0.1, 0.3), nz * rr(0.3, 1.2), W.hang * rr(0.8, 1.25), 0.3 * k + 0.1, rr(1.0, 1.6) * (0.4 + 0.8 * k), schnee(KALKD), 0.2 * nass); F[q + RISE] = -rr(0.08, 0.22); }
    // Druckwelle: zwei weite, dünne Schleier geben dem Treffer Masse, ohne Steine und Kerbe zu verdecken
    if (ball === W && k > 0.4) for (let i = 0; i < 2; i++) { q = f.p(T.haze, x + nx * (0.4 + 0.7 * i) * k, y - 0.15 * i, z + nz * (0.4 + 0.7 * i) * k, nx * (2.2 - i) * k, 0.1, nz * (2.2 - i) * k, rr(0.9, 1.5) * (0.6 + 0.6 * k), 0.5 * k, (1.7 + 0.8 * i) * k, schnee(i ? KALKD : KALK), 0.34 * nass); F[q + RISE] = -0.1; }
    const drueber = h.krone ? 0.5 : 0; for (let i = 0; i < ball.split; i++) { const hin = rnd() < drueber ? -1 : 1, v = rr(2.2, 6.4) * (0.62 + 0.42 * k), a = rs(0.85), g = 0.055 * rr(0.6, 1.6) * (0.8 + 0.4 * k); q = f.p(T.shard, ox, hin < 0 ? max(oy, h.T + 0.3) : oy, oz, nx * v * hin * rr(0.4, 1) + X[0] * a * v, ny * v + rr(-0.2, 0.75) * v * 0.8, nz * v * hin * rr(0.4, 1) + X[2] * a * v, rr(1, 2), g, g * 0.95, rnd() < 0.45 ? h.ziegel ? P.brickPale : HELL : h.ziegel ? P.brick : pick(ROCKS), 1); F[q + SPIN] = rs(18); }
    const wand = flach ? null : { x, z, nx, nz, y0: h.art === 'mauer' ? this.H(x + nx * 0.4, z + nz * 0.4) + 0.56 : h.b.y + 0.8, v: h.art === 'mauer' ? 0.14 : 0.2 }, tint = h.farbe && h.stoff === 1 ? h.farbe.map(v => min(1, v * 1.25)) : null;
    for (let i = 0; i < W.stueck; i++) { const v = (0.6 + 1.5 * k) * rr(0.5, 1.25), g = s.S.r * rr(0.34, 0.5); if (h.krone && rnd() < 0.55) { this.brocken(x + X[0] * rs(0.2), max(y, h.T + 0.35), z + X[2] * rs(0.2), h.dx * v * 1.1 + X[0] * rs(0.8), rr(0.8, 2.4), h.dz * v * 1.1 + X[2] * rs(0.8), [g, g * 0.8, g * 0.9], s.tint, null, rr(110, 160)); continue; } this.brocken(x + nx * g + X[0] * rs(0.1), y + rs(0.1), z + nz * g + X[2] * rs(0.1), nx * v + X[0] * rs(2.1), rr(-0.6, 1.4) + ny * 2, nz * v + X[2] * rs(2.1), [g, g * rr(0.65, 0.95), g * rr(0.8, 1.1)], s.tint, wand, rr(110, 160)); } // der Stein selbst zerspringt
    for (let i = 0; i < W.brock; i++) { const g = (0.055 + 0.06 * k) * rr(0.7, 1.35); if (h.krone && rnd() < 0.45) { this.brocken(x + X[0] * rs(0.35), h.T + rr(0.3, 0.6), z + X[2] * rs(0.35), h.dx * rr(0.6, 2.2) + X[0] * rs(0.7), rr(0.6, 2), h.dz * rr(0.6, 2.2) + X[2] * rs(0.7), [g * 1.2, g * 0.75, g], h.ziegel ? P.brickPale : HELL, null, rr(120, 180)); continue; } this.brocken(x + nx * g + X[0] * rs(0.28) * k, y + rs(0.22) * k, z + nz * g + X[2] * rs(0.28) * k, nx * rr(0.2, 0.9) + X[0] * rs(0.8), rr(-0.6, 0.5), nz * rr(0.2, 0.9) + X[2] * rs(0.8), [g * rr(1, 1.5), g * rr(0.55, 0.85), g], rnd() < 0.55 ? h.ziegel ? P.brickPale : HELL : tint || (h.ziegel ? P.brick : pick(ROCKS)), wand, rr(120, 180), i * rr(0.05, 0.2)); }
    if (k > 0.8 && !flach && ball === W) this.rieseln(h, X); if (W.r > 0.15 && !h.krone && !flach && h.stoff === 1 && !(h.art === 'mauer' && this.offeneWand(h.k))) this.narbe(h, W);
  }
  gestein(h) { const w = this.world; return (h.art === 'mauer' ? gesteinAn(w, h.k) : h.art === 'bau' ? gestein(w, h.b.pl) : null) || STEIN; }
  offeneWand(i) { const w = this.world; return stufe(w.whp[i] / (w.wallHp(i) || 1)) > 1; } // ab Stufe 2 zeigt die Mauer ihren Kern selbst
  // Ein schwerer Treffer geht durch die ganze Wand: aus den Fugen ringsum rieselt Mörtel
  rieseln(h, X) {
    const { KALK, KALKD } = this.gestein(h);
    const f = this.fx, L = []; for (let i = 0; i < 7; i++) L.push([rs(2.3), rr(-0.4, 1.1)]); f.run(0.8, (dt, k, e) => { for (e.a += dt * 34 * (1 - k); e.a > 1; e.a--) { const [u, v] = pick(L), y = min(h.y + v, h.T - 0.12); f.p(T.flake, h.x + X[0] * (u + rs(0.06)) + h.n[0] * 0.05, y, h.z + X[2] * (u + rs(0.06)) + h.n[2] * 0.05, h.n[0] * 0.25, -0.4, h.n[2] * 0.25, rr(0.7, 1.2), 0.028, 0.02, KALK, 0.85); if (rnd() < 0.22) { const o = f.p(T.schleier, h.x + X[0] * u + h.n[0] * 0.1, y - 0.1, h.z + X[2] * u + h.n[2] * 0.1, 0, -0.5, 0, rr(0.8, 1.3), 0.08, 0.3, KALKD, 0.24); f.F[o + RISE] = -0.5; } } });
  }
  // Stein durch Dach, Fachwerk oder Palisade
  gebaelk(s, h, W) {
    const f = this.fx, F = f.F, { x, y, z } = h, k = W.k, [nx, ny, nz] = h.n, dach = h.stoff === 4, putz = h.stoff === 2, c0 = (h.farbe || WOODS[1].map((v, i) => v * P.wood[i])).map(v => min(1, v * 1.15)), X = kn(nz, 0, -nx + 1e-6), auf = dach ? 1 : 0.25, m = f.sees(x, y, z, 5) ? 1 : 0; let q;
    for (let i = 0; i < m * round(5 + 9 * k); i++) { const v = rr(0.8, 3.6) * (0.5 + 0.6 * k); q = f.p(T.strahl, x, y + 0.05, z, nx * v + rs(0.9), ny * v + auf * rr(0.3, 1.4), nz * v + rs(0.9), rr(0.9, 1.6), 0.1 + 0.06 * k, rr(0.3, 0.55) * (0.5 + 0.7 * k), putz ? C.pale : C.dust, 0.42); F[q + RISE] = rr(-0.1, 0.15); }
    for (let i = 0; i < m * round((dach ? 14 : putz ? 7 : 4) * (0.5 + k)); i++) { const v = rr(2, 5.4) * (0.55 + 0.5 * k), a = rnd() * TAU, m = rr(0.75, 1.2), g = rr(0.045, 0.085); q = f.p(T.shard, x, y + 0.06, z, nx * v * 0.7 + cos(a) * v * 0.55, (0.35 + 0.65 * rnd()) * v * (dach ? 0.95 : 0.6), nz * v * 0.7 + sin(a) * v * 0.55, rr(1.2, 2.4), g, g, putz ? C.pale : c0.map(v => v * m), 1); F[q + SPIN] = rs(15); }
    for (let i = 0; i < m * round((dach ? 8 : 14) * (0.5 + 0.7 * k)); i++) { const v = rr(1.8, 5) * (0.6 + 0.4 * k), a = rnd() * TAU; q = f.p(T.chip, x, y + 0.05, z, nx * v * 0.8 + cos(a) * v * 0.5, rr(0.3, 0.95) * v * 0.8, nz * v * 0.8 + sin(a) * v * 0.5, rr(1, 2), rr(0.05, 0.1), 0.08, pick([C.wood, P.woodPale, LATTE]), 1); F[q + SPIN] = rs(16); }
    for (let i = 0; i < round((dach ? 2 : 1.5) + 3 * k); i++) f.debris('beam', x + rs(0.2), y + 0.15, z + rs(0.2), nx * rr(0.6, 2.2) + rs(1.3), rr(1.2, 3.6) * (dach ? 1 : 0.6), nz * rr(0.6, 2.2) + rs(1.3), [rr(0.28, 0.62) * (0.7 + 0.4 * k), rr(0.5, 0.9), rr(0.5, 0.9)], pick(WOODS), rr(5, 9));
    if (dach) this.narbe({ ...h, dach: 1 }, { ...W, r: W.r * 1.15 }); else { const g = s.S.r * 0.95; this.brocken(x + nx * g, y, z + nz * g, nx * 0.9 + X[0] * rs(0.6), 0.2, nz * 0.9 + X[2] * rs(0.6), [g, g * 0.93, g], s.tint, h.art === 'geraet' ? null : { x, z, nx, nz, y0: -99, v: 0 }, rr(40, 60), 0, 'stein'); if (putz && W.r > 0.15) this.narbe(h, W); }
  }
  // Stein in die Erde: Fontäne, Klumpen, Krater. Der Stein bleibt halb stecken oder rollt aus
  acker(s, h, W) {
    const f = this.fx, F = f.F, { x, y, z } = h, k = W.k, v0 = sqrt(2 * 9.4 * W.fontaene), hx = h.dx / (hypot(h.dx, h.dz) || 1), hz = h.dz / (hypot(h.dx, h.dz) || 1), m = f.sees(x, y, z, 5) ? 1 : 0; let q; // m = 0: außerhalb des Bildes entsteht nur, was liegen bleibt
    const erd = () => f.snowy(rnd() < 0.68 ? ERDED : ERDE, 0.35), nk = m * round(9 + 11 * k), nh = m * round(7 + 13 * k); for (let i = 0; i < nk + nh; i++) { const kern = i >= nk, a = TAU * (i + rnd() * 0.8) / (kern ? nh : nk), w = kern ? rr(0, 0.2) : rr(0.32, 0.8), v = v0 * (kern ? rr(0.5, 1.04) : rr(0.38, 0.78)), g = (kern ? rr(0.15, 0.25) : rr(0.12, 0.2)) * (0.55 + 0.7 * k); q = f.p(T.spritzer, x + cos(a) * 0.16 * k, y + 0.02, z + sin(a) * 0.16 * k, cos(a) * w * v * 0.62 + hx * 0.6, v, sin(a) * w * v * 0.62 + hz * 0.6, 2 * v / 9.4 * rr(0.85, 1), g, g * 1.25, erd(), 1); }
    for (let i = 0; i < m * round(8 + 14 * k); i++) { const a = rnd() * TAU, e = i / (8 + 14 * k), v = v0 * (0.12 + 0.72 * e) * rr(0.85, 1.1), w = 0.34 - 0.2 * e; q = f.p(T.erde, x + cos(a) * 0.14 * k, y + 0.06, z + sin(a) * 0.14 * k, cos(a) * v * w + hx * 0.5, v, sin(a) * v * w + hz * 0.5, 2 * v / 9 * rr(0.8, 1.1) + 0.25, 0.12 + 0.1 * k, rr(0.24, 0.36) * (0.5 + 0.65 * k), erd(), rr(0.8, 0.95)); F[q + SPIN] = rs(2); }
    for (let i = 0; i < m * round(6 + 8 * k); i++) { const a = rnd() * TAU, v = rr(0.8, 2.6) * (0.6 + 0.6 * k); q = f.p(T.strahl, x + cos(a) * 0.15, y + 0.1, z + sin(a) * 0.15, cos(a) * v * 1.8, rr(0.2, 0.7), sin(a) * v * 1.8, rr(0.8, 1.5), 0.14, rr(0.3, 0.52) * (0.55 + 0.7 * k), f.snowy(C.earth, 0.5), 0.42 * f.dry); F[q + RISE] = 0.05; }
    for (let i = 0; i < m * round(9 + 14 * k); i++) { const a = rnd() * TAU, e = rr(0.25, 1), v = v0 * rr(0.35, 0.95), g = rr(0.03, 0.075) * (0.75 + 0.5 * k), gras = rnd() < 0.3; q = f.p(gras ? T.leaf : T.klumpen, x, y + 0.1, z, cos(a) * e * v * 0.42 + hx, v, sin(a) * e * v * 0.42 + hz, gras ? rr(1, 1.8) : rr(9, 16), g, g, gras ? pick(GRAS) : rnd() < 0.6 ? ERDED : ERDE, 1); F[q + SPIN] = rs(gras ? 8 : 14); }
    for (let i = 0; i < round(2 + 4 * k); i++) { const a = rnd() * TAU, v = rr(0.8, 1.7), g = rr(0.045, 0.085) * (0.8 + 0.6 * k); this.brocken(x, y + 0.15, z, cos(a) * v + hx * 0.6, v0 * rr(0.35, 0.6), sin(a) * v + hz * 0.6, [g * 1.2, g * 0.8, g], rnd() < 0.7 ? ERDE : ERDED, null, rr(30, 60)); }
    f.decal('crater', x, z, { r: W.krater * rr(0.9, 1.1), life: 90 }); const g = s.S.r * s.k, still = rnd() < 0.6; if (W.krater < 0.4) { if (rnd() < 0.7) this.leg({ x, y: y + g * 0.35, z, q: Q4.setFromAxisAngle(HOCH, rnd() * TAU), sx: g, sy: g * 0.93, sz: g, r: g, tint: s.tint, sek: rr(25, 45), art: 'stein' }); return; }
    if (still) { Q4.setFromAxisAngle(V3.set(rs(1), rs(1), rs(1)).normalize(), rnd() * PI); this.leg({ x, y: y + g * 0.16, z, q: Q4, sx: g, sy: g * 0.93, sz: g, r: g, tint: s.tint, sek: rr(50, 65), art: 'stein' }); } // zu zwei Fünfteln eingegraben
    else { const v = rr(1.7, 2.6) * (0.75 + 0.35 * k); this.brocken(x + hx * 0.3, y + g, z + hz * 0.3, hx * v + rs(0.3), 1.1, hz * v + rs(0.3), [g, g * 0.93, g], s.tint, null, rr(50, 65), 0, 'stein'); }
  }
  // Ins Wasser: weiße Säule, die in sich zusammenfällt, dazu Ringe. Ein Stein bleibt nicht
  platsch(h, W) {
    const f = this.fx, F = f.F, { x, y, z } = h, k = W.k, v0 = sqrt(2 * 7.6 * W.saeule), c = f.dunkel(C.foam, C.foamS), c2 = f.dunkel(C.water, C.waterS); let q; this.erschuettern(W.stoss * 0.4, h);
    for (let i = 0; i < round(10 + 18 * k); i++) { const a = rnd() * TAU, e = rnd() ** 1.4, w = rr(0.04, 0.3) * (1 - 0.7 * e), v = v0 * (0.3 + 0.72 * e); q = f.p(T.gischt, x + cos(a) * 0.1, y, z + sin(a) * 0.1, cos(a) * w * v * 0.4, v, sin(a) * w * v * 0.4, rr(0.7, 1.15) * (0.75 + 0.35 * k), 0.09 + 0.08 * k, rr(0.2, 0.38) * (0.55 + 0.65 * k), rnd() < 0.6 ? c : c2, rr(0.55, 0.8)); F[q + GYF] = y; }
    for (let i = 0; i < round(16 + 34 * k); i++) { const a = rnd() * TAU, v = v0 * rr(0.35, 0.95), w = rr(0.12, 0.5); q = f.p(T.drop, x + cos(a) * 0.12, y, z + sin(a) * 0.12, cos(a) * w * v, v, sin(a) * w * v, 2, rr(0.028, 0.05) * (0.8 + 0.4 * k), 0.03, c2, 0.9); F[q + GYF] = y - 0.02; F[q + PHF] = -1; }
    for (let i = 0; i < 4; i++) f.later(i * 0.17, () => { const r = f.p(T.ring, x, y + 0.03, z, 0, 0, 0, 1.5 + 0.5 * k, 0.15, (0.7 + 0.42 * i) * (0.55 + 0.75 * k), c, 0.6 - 0.11 * i); f.F[r + GYF] = -99; });
  }
  // Pechguss: brennende Strähnen stürzen von der Mauer, unten läuft die Lache auseinander und das Feuer mit ihr
  pech(e) {
    const f = this.fx, a = e.from || [e.x, e.y + 3, e.z], y = this.boden(e.x, e.z), tf = sqrt(2 * max(0.2, a[1] - y) / 9), R = 1.75; f.pour(a, [e.x, y, e.z], 1.15, { fire: 1, spread: true });
    f.later(tf * 0.92, () => {
      f.decal('pitch', e.x, e.z, { r: 1.5, life: 34 }); f.decal('scorch', e.x, e.z, { r: 1.9, life: 75 }); if (!f.sees(e.x, y, e.z, 4)) return; for (let i = 0; i < 22; i++) { const w = rnd() * TAU, v = rr(1.4, 4.2), q = f.p(T.ooze, e.x, y + 0.12, e.z, cos(w) * v, rr(1.2, 3.2), sin(w) * v, rr(0.6, 1.1), rr(0.03, 0.06), 0.03, lin('#7a3a14'), 0.96); f.F[q + FX.HEAT] = rr(0.9, 1.6); }
      f.run(1.5, (dt, k, o) => {
        const r = R * sqrt(min(1, k * 1.5));
        for (o.a += dt * 62 * f.density * (1 - 0.7 * k); o.a > 1; o.a--) {
          const w = rnd() * TAU, l = r * (0.55 + 0.45 * sqrt(rnd())), X = e.x + cos(w) * l, Z = e.z + sin(w) * l;
          const ground = this.boden(X, Z), size = rr(0.15, 0.28) * (1 - 0.45 * k);
          f.p(T.sheet, X, ground - 0.02, Z, 0, 0, 0, rr(0.34, 0.58), size, size * 0.6, C.white, 0.92);
          if (rnd() < 0.09) FX.soot(f, X, ground, Z, 0.7);
          if (rnd() < 0.2) FX.spark(f, X, ground + 0.2, Z, 2.2);
        }
      });
    }); return true;
  }
  // Brandtopf: zerplatzt dort, wo er wirklich auftrifft, und läuft an der Wand herunter
  feuer(s, h) {
    if (h.nass) return this.fx.burst('splash', h.x, h.y, h.z, { s: 0.7 });
    const f = this.fx, { x, y, z } = h, [nx, ny, nz] = h.n, g = s.S.hs || 1; FX.BURST.spark(f, x + nx * 0.1, y, z + nz * 0.1, {}, 1.3); for (let i = 0; i < 7; i++) { const q = f.p(T.shard, x, y, z, nx * rr(0.6, 2.4) + rs(1.4), rr(0.6, 2.6), nz * rr(0.6, 2.4) + rs(1.4), rr(0.9, 1.6), rr(0.03, 0.06), 0.045, lin('#a8623c'), 1); f.F[q + SPIN] = rs(14); }
    FX.BURST.pitchfire(f, x + nx * 0.12, h.art === 'boden' ? y : y - 0.1, z + nz * 0.12, { secs: 1.6, ground: h.art === 'boden' }, g * 1.15);
    for (let i = 0; i < 10; i++) { const a = rnd() * TAU, v = rr(0.9, 2.6), q = f.p(T.ooze, x + nx * 0.08, y + 0.1, z + nz * 0.08, nx * 1.2 + cos(a) * v, rr(0.6, 2.4), nz * 1.2 + sin(a) * v, rr(0.6, 1), rr(0.03, 0.055), 0.03, lin('#7a3a14'), 0.96); f.F[q + FX.HEAT] = rr(0.9, 1.6); } // brennende Spritzer
    if (ny < 0.5 && h.art !== 'boden') f.run(1.5, (dt, k, e) => { for (e.a += dt * 14 * (1 - k); e.a > 1; e.a--) FX.flame(f, x + nx * 0.1 + rs(0.12), y - 1.1 * k * rnd() - 0.1, z + nz * 0.1 + rs(0.12), 0.42 * (1 - 0.5 * k)); });
  }

  // Mauer ohne Geschoss getroffen: Der Widder stößt dicht über dem Sockel, eine Sprengung reißt Löcher auf ihrer Seite
  stumpf(e, w) {
    const X = e.x + 0.5, Z = e.z + 0.5, f = this.fx, K = this.knall && f.t - this.knall.t < 0.4 && hypot(this.knall.x - X, this.knall.z - Z) < 6 ? this.knall : null; if (!K && this.gemeldet(X, Z)) return; let u = K, best = 2.8; if (!u) for (const q of w.near(X, Z, 2.8)) if (UNITS[q.u]?.engine && w.foe(q.pl, w.wown[e.i])) { const l = hypot(q.x - X, q.z - Z); if (l < best) { best = l; u = q; } } if (!u || w.wk[e.i] < 2) return;
    const y = this.H(u.x, u.z) + (K ? rr(0.9, 1.9) : 0.95), l = hypot(X - u.x, Z - u.z) || 1, s = K ? rs(0.3) : 0, h = this.mauer(e.i, u.x, y, u.z, X + (Z - u.z) / l * s, y, Z - (X - u.x) / l * s); if (!h || h.krone) return; h.dx = (X - u.x) / l; h.dy = 0; h.dz = (Z - u.z) / l; if (K) this.narbe(h, e.dmg > 120 ? WUCHT.boulder : WUCHT.stone); else this.mauerwerk({ S: { r: 0.12 }, tint: HELL }, h, { ...WUCHT.stone, stueck: 0, stoss: 0 });
  }

  // ---------- Pfeile und Bolzen ----------
  // An Stein prallen sie mit blassem Funken ab und liegen am Fuß, in Holz, Erde und Gerät bleiben sie stecken
  pfeil(s, h) {
    const f = this.fx, S = s.S, Pf = this.pfeile, { x, y, z, dx, dy, dz } = h, [nx, ny, nz] = h.n, speer = S.g === 'spear', lang = S.sc[2] * (speer ? 1.95 : 1), dick = S.sc[0] * (speer ? 1.35 : 1), tint = S.fire ? [0.12, 0.1, 0.09] : s.o.team || (speer ? NEUTRAL : FEDER), roll = (s.roll + s.T * 9) % TAU, leben = rr(90, 120); let q;
    if (h.nass) { if (f.sees(x, y, z, 1)) FX.BURST.splash(f, x, y, z, {}, speer ? 0.45 : 0.22); return; } const nah = f.sees(x, y, z, 1.5), stein = h.art !== 'boden' && (h.stoff === 1 || h.stoff === 5 || h.stoff === 2 && rnd() < 0.5);
    if (stein) {
      if (nah) { q = f.p(T.kalk, x + nx * 0.06, y, z + nz * 0.06, 0, 0, 0, 0.06, 0.09 * dick, 0.15 * dick, HELL, 0.45); f.F[q + ROT] = rnd() * TAU; for (let i = 0; i < 3; i++) { q = f.p(T.spark, x + nx * 0.04, y, z + nz * 0.04, nx * rr(0.6, 2) + rs(1), rr(0.1, 1.5), nz * rr(0.6, 2) + rs(1), rr(0.12, 0.3), 0.02, 0.01, f.dunkel(HELL, C.sparkS), 0.8); } q = f.p(T.strahl, x + nx * 0.05, y, z + nz * 0.05, nx * 0.9, 0.1, nz * 0.9, rr(0.4, 0.7), 0.05, 0.17 * dick, KALKD, 0.4); }
      if (rnd() < 0.7) { const v = rr(0.8, 2.1), a = rs(1.4), X = nz, Z = -nx; this.lose.push({ art: 'pfeil', x: x + nx * 0.25, y: y + (ny > 0.5 ? 0.12 : 0), z: z + nz * 0.25, vx: nx * v + X * a + (ny > 0.5 ? dx * 1.5 : 0), vy: rr(-0.4, 1.5) + ny * 1.2, vz: nz * v + Z * a + (ny > 0.5 ? dz * 1.5 : 0), q: new THREE.Quaternion().setFromUnitVectors(V3.set(0, 0, 1), S3.set(dx, dy, dz).normalize()), ax: rs(7) + nz * 9, ay: rs(8), az: rs(7) - nx * 9, r: 0.03, lang, dick, tint, roll, t: 0, wand: ny > 0.5 ? null : { x, z, nx, nz, y0: -99, v: 0 }, warte: 0, sek: leben }); } // der Schaft wirbelt und fällt an der Wand herunter
      else if (nah) for (let i = 0; i < 4; i++) { q = f.p(T.chip, x + nx * 0.05, y, z + nz * 0.05, nx * rr(0.6, 2) + rs(0.9), rr(0.2, 1.6), nz * rr(0.6, 2) + rs(0.9), rr(0.8, 1.5), rr(0.02, 0.045), 0.03, pick([P.woodPale, C.wood, FEDER]), 1); f.F[q + SPIN] = rs(16); } return;
    }
    const voll = h.art === 'boden' && Pf.leb > 430 && rnd() < 0.62; // im dichten Hagel zerbrechen viele, dafür stehen die übrigen lange genug, dass das Feld gespickt bleibt
    const D = kn(dx + rs(0.06), dy + rs(0.06), dz + rs(0.06)), t = 0.1 + 0.08 * rnd(), an = h.art === 'mauer' || h.art === 'bau' ? h.k : 0; q = voll ? null : Pf.setz(x + D[0] * t, y + D[1] * t, z + D[2] * t, D[0], D[1], D[2], roll, f.t, { lang, dick, tint, leben, an, zit: h.art === 'boden' ? 0.1 : 0.15 });
    if (q && (h.art === 'geraet' || h.art === 'bau')) { const id = h.u ? h.u.id : h.k, M = h.u ? this.gerLage(h.u) : this.lage(h.b); if (M) { I4.copy(M).invert(); P3.set(...D).transformDirection(I4); q.tor = h.tor ? h.b.id : 0; q.lok = [h.lok[0] + P3.x * t, h.lok[1] + P3.y * t, h.lok[2] + P3.z * t, P3.x, P3.y, P3.z]; let L = this.anTeil.get(id); if (!L) this.anTeil.set(id, L = { e: M.elements.slice(), L: [] }); L.L.push(q); if (h.u && L.L.length > 26) Pf.weg(L.L.shift(), f.t, 1); } } // steckt im Gerät und fährt mit
    if (nah) { if (h.art === 'boden') { FX.puffs(f, x, y, z, 2, 0.45, 0.42, f.snowy(C.earth, 0.8), 0.34, 0.6); if (rnd() < 0.5) { q = f.p(T.klumpen, x, y + 0.05, z, rs(0.7), rr(0.6, 1.4), rs(0.7), rr(1.5, 3), 0.022, 0.02, ERDED, 1); } } else for (let i = 0; i < 3; i++) { q = f.p(T.chip, x + nx * 0.04, y, z + nz * 0.04, nx * rr(0.4, 1.4) + rs(0.7), rr(0.2, 1.2), nz * rr(0.4, 1.4) + rs(0.7), rr(0.6, 1.2), rr(0.03, 0.055), 0.04, pick([C.wood, P.woodPale]), 1); f.F[q + SPIN] = rs(14); } if (speer) f.debris('rock', x, y, z, rs(0.8), 1, rs(0.8), [0.03, 0.03, 0.04], ERDE, 1.5); }
    if (S.fire) { const X = x - D[0] * 0.1, Y = y - D[1] * 0.1, Z = z - D[2] * 0.1, g = S.fire; f.run(2.8, (dt, k, e) => { FX.halo(f, X, Y + 0.1, Z, g * 2.2, 0.5 * (1 - k)); for (e.a += dt * 16 * (1 - k); e.a > 1; e.a--) FX.flame(f, X, Y, Z, g * (1 - 0.5 * k)); }); if (g > 0.4) FX.BURST.pitchfire(f, X, Y, Z, { secs: 0.9 }, 0.6); }
  }
  // Treffer an einer Figur: Rüstung lässt gelegentlich einen Schaft abspringen, sonst verschwindet er in Wams und Schild
  koerper(s, h, u) {
    const f = this.fx, d = UNITS[u.u], hart = d && (d.armor === 'plate' || d.armor === 'mail'), { x, y, z } = h, S = s.S; if (S.fire) FX.BURST.pitchfire(f, x, y - 0.2, z, { secs: 0.5 }, 0.32); if (!f.sees(x, y, z, 1.5)) return;
    if (hart && rnd() < 0.55) { this.pfeil(s, { ...h, n: kn(-h.dx, 0.2, -h.dz), art: 'bau', k: 0, stoff: 5 }); return; } FX.puffs(f, x, y, z, 2, 0.4, 0.36, C.dust, 0.3, 0.5); if (f.blood && rnd() < 0.4) FX.BURST.blood(f, x, y, z, { dir: [h.dx, h.dy, h.dz] }, 0.5);
  }

  // ---------- Brocken: fallen, poltern die Wand hinab, springen am Sockel ab, bleiben liegen ----------
  brocken(x, y, z, vx, vy, vz, g, tint, wand, sek, warte = 0, art = 'brocken') { if (this.lose.length > 130) return; this.lose.push({ art, x, y, z, vx, vy, vz, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rs(3), rs(3), rs(3))), ax: rs(7), ay: rs(4), az: rs(7), sx: g[0], sy: g[1], sz: g[2], r: min(g[0], g[1], g[2]), tint, wand, sek, warte, t: 0 }); }
  bewege(dt) {
    const B = this.lose, f = this.fx, R = f.prop.rock, K = f.prop.kugel, A = f.prop.arrow; for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i]; if (b.warte > 0) { b.warte -= dt; continue; } let ruht = false; const roll = b.art === 'stein', pf = b.art === 'pfeil';
      if (dt > 0) {
        b.t += dt; b.vy -= 9.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const w = hypot(b.ax, b.ay, b.az); if (w > 0.01) b.q.premultiply(Q4.setFromAxisAngle(V3.set(b.ax / w, b.ay / w, b.az / w), w * dt));
        const W = b.wand; if (W) { const v = b.y < W.y0 ? W.v : 0, e = (b.x - W.x) * W.nx + (b.z - W.z) * W.nz - b.r * 0.85; if (e < v) { b.x += W.nx * (v - e); b.z += W.nz * (v - e); const vn = b.vx * W.nx + b.vz * W.nz, ab = v && !b.sockel; if (vn < 0.4 || ab) { const j = (ab ? rr(0.9, 1.9) : rr(0.08, 0.45) - min(0, vn) * 0.25) - min(vn, 0.4); b.vx += W.nx * j + W.nz * rs(0.35); b.vz += W.nz * j - W.nx * rs(0.35); if (ab) { b.sockel = 1; b.vy = max(-b.vy * 0.16, 0.5); } else b.vy *= 0.93; b.ax += rs(6); b.ay += rs(3); b.az += rs(6); if (!pf && b.r > 0.045 && f.sees(b.x, b.y, b.z, 1)) FX.puffs(f, b.x, b.y, b.z, 1, 0.35, 0.3, KALKD, 0.3, 0.5); } } }
        const g = this.grund(b.x, b.z, b.y) + b.r * (pf ? 1 : 0.8); if (b.y < g) { b.y = g; if (this.boden(b.x, b.z) <= WASSER && this.H(b.x, b.z) < -0.4) { if (!pf) FX.BURST.splash(f, b.x, WASSER, b.z, {}, 0.3); B[i] = B[B.length - 1]; B.pop(); continue; }
          if (b.vy < -1.5 && !b.auf) { b.auf = 1; b.vy = min(1.7, -b.vy * (pf ? 0.2 : 0.24)); b.vx *= 0.62; b.vz *= 0.62; b.ax *= 0.6; b.ay *= 0.5; b.az *= 0.6; if (!pf && b.r > 0.06 && f.sees(b.x, b.y, b.z, 1)) FX.puffs(f, b.x, b.y - b.r, b.z, 2, 0.5, 0.4, f.snowy(C.dust, 0.6), 0.3, 0.6); } // ein einziges, flaches Nachsetzen
          else { b.vy = 0; const H = this.H, sx = H(b.x - 0.3, b.z) - H(b.x + 0.3, b.z), sz = H(b.x, b.z - 0.3) - H(b.x, b.z + 0.3), v = hypot(b.vx, b.vz); if (roll) { const br = max(0, 1 - dt * (0.9 + 0.5 / (v + 0.2))); b.vx = b.vx * br + sx * 5 * dt; b.vz = b.vz * br + sz * 5 * dt; b.ax = b.vz / b.r; b.ay = 0; b.az = -b.vx / b.r; } else { const br = 1 - min(1, (pf ? 9 : 6) * dt); b.vx *= br; b.vz *= br; b.ax *= br; b.ay *= br; b.az *= br; } if (hypot(b.vx, b.vz) < 0.14 && b.t > 0.2) ruht = true; } }
        if (b.t > 9) ruht = true;
      }
      if (pf) { S3.set(0, 0, 1).applyQuaternion(b.q); const e = f.eye, zk = clamp(0.56 + (hypot(b.x - e.x, b.y - e.y, b.z - e.z) - 20) / 70, 0.56, 1.3), l = 0.42 * b.lang * zk; if (ruht) { const k = 1 / (hypot(S3.x, S3.z) || 1), Dx = S3.x * k, Dz = S3.z * k, X = b.x + Dx * l, Z = b.z + Dz * l, yv = this.grund(b.x - Dx * l, b.z - Dz * l, b.y), yn = this.grund(X, Z, b.y), y = min(b.y + 0.05, yn + 0.02); this.pfeile.setz(X, y, Z, ...kn(Dx * 2 * l, clamp(yn - yv, -0.3, 0.3) + 0.03, Dz * 2 * l), b.roll, f.t, { lang: b.lang * 0.84, dick: b.dick * 0.9, tint: b.tint, zit: 0, leben: b.sek, an: 0 }); } else { const zr = f.schlank(f.weit(b.x, b.y, b.z), b.lang > 1.2); FX.aim(M4, b.x + S3.x * l, b.y + S3.y * l, b.z + S3.z * l, S3.x, S3.y, S3.z, b.dick * zr, b.dick * zr, b.lang * zk, b.roll); A.put(M4, b.tint); } }
      else if (ruht) this.leg({ x: b.x, y: b.y, z: b.z, q: b.q, sx: b.sx, sy: b.sy, sz: b.sz, r: b.r, tint: b.tint, sek: b.sek, art: b.art }); else (roll ? K : R).put(M4.compose(P3.set(b.x, b.y, b.z), b.q, S3.set(b.sx, b.sy, b.sz)), b.tint);
      if (ruht) { B[i] = B[B.length - 1]; B.pop(); }
    }
  }
  leg(o) { const L = this.liegt, A = new Float32Array(16); M4.compose(P3.set(o.x, o.y, o.z), o.q, S3.set(o.sx, o.sy, o.sz)).toArray(A); let n = 0, alt = null; for (const q of L) if (q.art === o.art && !q.geht) { n++; if (!alt || q.ende < alt.ende) alt = q; } if (alt && n >= (o.art === 'stein' ? 40 : 150)) { alt.geht = 1; alt.ende = min(alt.ende, this.fx.t + 1.6); } L.push({ A, x: o.x, y: o.y, z: o.z, r: o.r, tint: o.tint, art: o.art, ende: this.fx.t + o.sek }); }
  liegendes() { const f = this.fx, t = f.t, R = f.prop.rock, K = f.prop.kugel; let raus = false; for (const q of this.liegt) { const e = q.ende - t; if (e < 0) { raus = true; continue; } if (e < 1.6) { const k = 1 - e / 1.6; q.A[13] = q.y - k * k * (q.r * 1.9 + 0.06); } if (f.sees(q.x, q.y, q.z, 0.6)) (q.art === 'stein' ? K : R).roh(q.A, 0, q.tint); } if (raus) this.liegt = this.liegt.filter(q => q.ende >= t); }

  // ---------- Narben setzen, führen, entfernen ----------
  narbe(h, W, o = {}) {
    const N = this.narben, t = this.fx.t, dach = !!h.dach, n = h.n; let zahl = 0, alt = null, alle = 0, aelt = null; for (const q of N.alle()) { alle++; if (!aelt || q.t0 < aelt.t0) aelt = q; if (q.k !== h.k) continue; zahl++; if (!alt || q.t0 < alt.t0) alt = q; const e = hypot(q.P[0] - h.x, q.P[1] - h.y, q.P[2] - h.z); if (e < (q.r + W.r) * 0.72) { if (o.alt) return null; const r = min(max(q.r, W.r) * 1.32, sqrt(q.r * q.r + 0.5 * W.r * W.r)); if (r > q.r) { q.h *= r / q.r; q.tief *= r / q.r; q.r = r; N.schreib(q); } return q; } } // zweimal dieselbe Stelle: der Krater wird größer
    if (zahl >= (h.k >= 0 ? JE : 10)) N.weg(alt, t); if (alle >= NMAX) N.weg(aelt, t); const X = kn(n[2], 0, -n[0] + 1e-7), Y = kn(n[1] * X[2] - n[2] * X[1], n[2] * X[0] - n[0] * X[2], n[0] * X[1] - n[1] * X[0]), r = W.r * (o.g ?? rr(0.92, 1.1)), H = W.h * r / W.r, zuf = o.zuf ?? rnd(), m = dach ? GROSS + KLEIN + floor(zuf * DACH) : W.r > 0.33 ? floor(zuf * GROSS) : GROSS + floor(zuf * KLEIN), rand = h.art === 'mauer' ? this.randMauer(h, X, H) : this.randBau(h, X, Y, H);
    const q = N.setz({ k: h.k, ziegel: h.ziegel, r, h: H, tief: r * (dach ? 0.75 : 0.5), rund: h.rund || 0, muster: m, spiegel: (zuf * 97 % 1 < 0.5 ? -1 : 1) * (1 + (dach ? 0 : zuf * 31 % 1)), X, Y, Z: n, P: [h.x, h.y, h.z], rand, wand: h.art === 'mauer' ? { k: h.k, x: h.x, y: h.y, z: h.z, n, v: h.v, T: h.T, wk: h.wk } : null, vor: h.art === 'mauer' && this.pfeiler(h, X, r) ? 0.24 : 0.075 }, t - (o.alt || 0)); if (q && h.b) { this.lage(h.b); I4.copy(M4).invert(); const L = (v, w) => { V3.set(...v); w ? V3.applyMatrix4(I4) : V3.transformDirection(I4); return [V3.x, V3.y, V3.z]; }; q.b = h.b.id; q.lok = [L(X), L(Y), L(n), L(q.P, 1)]; q.M = M4.elements.slice(); } return q;
  }
  pfeiler(h, X, r) { const f = h.v !== undefined && this.stage.walls?.linie?.get(h.k); if (f) return (((-f.x * h.v) % 6) + 6) % 6 === 2; const x = h.k % this.world.N, z = (h.k / this.world.N) | 0, u = X[0] * h.x + X[2] * h.z, q = (((x * h.n[2] + z * h.n[0]) % 6) + 6) % 6 === 2, c = X[0] * (x + 0.5) + X[2] * (z + 0.5); return q && abs(u - c) < r + 0.24; } // walls.js setzt jeden sechsten Schritt einen Strebepfeiler: der Krater reißt ihn mit auf
  // Wie weit reicht die Fläche? Risse enden an Mauerecken, Türmen und unter den Zinnen
  randMauer(h, X, H) {
    const Q = h.v !== undefined && (h.v ? this.stage.walls?.flucht?.(h.k, h.x, h.z, h.v, j => this.world.wk[j] > 1 && abs(this.world.top[j] - h.T) < 0.12 && !this.offeneWand(j)) : [0.25, 0.25]); if (Q) return [max(-H, -Q[0]), min(H, Q[1]), max(-H, this.H(h.x + h.n[0] * 0.3, h.z + h.n[2] * 0.3) + 0.04 - h.y), min(H, h.T + (h.wk === 3 ? 0.2 : 0.16) - h.y)];
    const S = this.schraeg(h.k); if (S) { // über die Stücke derselben schrägen Flucht
      const w = this.world, N = w.N, dia = this.stage.walls.dia, u = X[0] * (h.x - S.mx) + X[2] * (h.z - S.mz), weit = e => { let j = h.k, P = S.p, l = Math.SQRT1_2 / 2; for (let c = 0; c < 3; c++) { const J = j + DX[e] + DZ[e] * N, t = (dia[J] & 7) - 1; if (t !== (P + 2 & 3) || abs(w.top[J] - h.T) > 0.12 || this.offeneWand(J)) break; l += Math.SQRT1_2; e = (e + 2 & 3) === t ? t + 1 & 3 : t; P = t; j = J; } return l; }, [a, b] = X[0] * S.lx + X[2] * S.lz > 0 ? [S.p, S.q] : [S.q, S.p];
      return [clamp(-weit(a) - u, -H, H), clamp(weit(b) - u, -H, H), max(-H, this.H(h.x + h.n[0] * 0.3, h.z + h.n[2] * 0.3) + 0.04 - h.y), min(H, h.T + (h.wk === 3 ? 0.2 : 0.16) - h.y)];
    }
    const w = this.world, i = h.k, N = w.N, [nx, , nz] = h.n, d = DX.findIndex((v, k) => v === nx && DZ[k] === nz), a = X[0] * h.x + X[2] * h.z, R = [0, 0]; for (const [k, s] of [[0, -1], [1, 1]]) { let j = i, lim = 0; const e = DX.findIndex((v, q) => v === Math.round(X[0] * s) && DZ[q] === Math.round(X[2] * s)); for (let q = 0; q < 3; q++) { const c = X[0] * (j % N + 0.5) + X[2] * (((j / N) | 0) + 0.5), auf = this.offen(j, e), J = j + DX[e] + DZ[e] * N; lim = c + s * (auf ? 0.5 - IN : 0.5); if (auf || w.wk[J] < 2 || abs(w.top[J] - h.T) > 0.12 || !this.offen(J, d) || this.offeneWand(J)) break; j = J; } R[k] = clamp(lim - a, -H, H); }
    return [R[0], R[1], max(-H, this.H(h.x + nx * 0.3, h.z + nz * 0.3) + 0.04 - h.y), min(H, h.T + (h.wk === 3 ? 0.2 : 0.16) - h.y)];
  }
  randBau(h, X, Y, H) {
    const b = h.b, M = this.lage(b); if (!M) return [-H, H, -H, H]; const rq = this.B.record(b).q, N = netz(rq.key, rq.geo); I4.copy(M).invert(); const k = h.rund || 0, probe = (u, v) => { const c = cos(u * k), s = sin(u * k), lx = k ? s / k : u, lz = k ? (c - 1) / k : 0, Z = [0, 1, 2].map(i => h.n[i] * c + X[i] * s), p = [0, 1, 2].map(i => [h.x, h.y, h.z][i] + X[i] * lx + Y[i] * v + h.n[i] * lz), a = V3.set(p[0] + Z[0] * 0.4, p[1] + Z[1] * 0.4, p[2] + Z[2] * 0.4).applyMatrix4(I4), e = S3.set(p[0] - Z[0] * 0.2, p[1] - Z[1] * 0.2, p[2] - Z[2] * 0.2).applyMatrix4(I4), q = N.strahl(a.x, a.y, a.z, e.x, e.y, e.z); return q && abs(q.t * 0.6 - 0.4) < 0.11; };
    const weit = f => { let e = 0; for (let q = 1; q <= 6; q++) { const v = H * q / 6; if (!f(v)) break; e = v; } return e < H * 0.99 ? min(H, e + H / 14) : H; }; return [-weit(v => probe(-v, 0)), weit(v => probe(v, 0)), -weit(v => probe(0, -v)), weit(v => probe(0, v))];
  }
  // Schiefe Türme nehmen ihre Narben und Pfeile mit
  neigen() { if (!this.B.neigung) return; const w = this.world, N = this.narben, fertig = new Map(); for (const q of N.alle()) { if (!q.b) continue; let M = fertig.get(q.b); if (M === undefined) { const b = w.bld(q.b); M = b ? this.lage(b, new THREE.Matrix4()) : null; fertig.set(q.b, M); } if (!M) { if (q.da !== 0) { q.da = 0; q.mr = q.r; const o = q.rand; q.rand = [0, 0, 0, 0]; N.schreib(q); q.rand = o; } continue; } const e = M.elements; let gleich = q.da !== 0; for (let i = 0; i < 16 && gleich; i++) if (abs(e[i] - q.M[i]) > 1e-5) gleich = false; if (gleich) continue; q.da = 1; q.M = e.slice(); for (const [k, v] of [['X', 0], ['Y', 1], ['Z', 2]]) { V3.set(...q.lok[v]).transformDirection(M); q[k] = [V3.x, V3.y, V3.z]; } V3.set(...q.lok[3]).applyMatrix4(M); q.P = [V3.x, V3.y, V3.z]; N.schreib(q); } }
  // Pfeile in Schirmwand, Widder oder Holzturm: bewegt sich das Teil, bewegen sie sich mit. Schlüssel > 0 Gerät, < 0 Bau
  mitfahren() { const w = this.world, P = this.pfeile; for (const [id, g] of this.anTeil) { const u = id > 0 ? w.unit(id) : w.bld(-id); if (g.L.length && this.runde % 30 === 0) g.L = g.L.filter(q => P.L[q.i] === q); if (!u || !g.L.length) { for (const q of g.L) if (P.L[q.i] === q) P.weg(q, this.fx.t, 0.6); this.anTeil.delete(id); continue; } const M = id > 0 ? this.gerLage(u) : this.B.neigung ? this.lage(u) : null; if (!M) continue; const e = M.elements; let gleich = true; for (let i = 0; i < 15 && gleich; i++) if (abs(e[i] - g.e[i]) > 4e-4) gleich = false; if (gleich) continue; g.e = e.slice(); for (const q of g.L) { if (P.L[q.i] !== q) continue; V3.set(q.lok[0], q.lok[1], q.lok[2]).applyMatrix4(M); P3.set(q.lok[3], q.lok[4], q.lok[5]).transformDirection(M); P.lage(q, V3.x, V3.y, V3.z, P3.x, P3.y, P3.z); } } }
  // Ausgebessert, eingestürzt oder schon bis auf den Kern offen (ab Stufe 2 zeigt ihn die Mauer selbst): Narbe weg. Geht ein Tor auf, fällt, was darin steckte
  pruefe() { const w = this.world, t = this.fx.t; for (const [id, g] of this.anTeil) if (id < 0) for (const q of g.L) if (q.tor) { const G = w.bld(q.tor)?.gate; if (!G || G.br || G.open > 0.3) this.pfeile.weg(q, t, 0.4); }
    let i = 0; for (const q of this.narben.alle()) { if ((i++ + this.runde / 8) % 6 >= 1) continue; if (q.k >= 0) { const m = w.wallHp(q.k), v = w.whp[q.k]; if (!w.wk[q.k] || v >= m - 0.5 || stufe(v / m) > 1) this.narben.weg(q, t, w.wk[q.k] ? 0.5 : 0.05); } else { const b = w.bld(q.b); if (!b || b.hp >= b.mhp - 0.5) this.narben.weg(q, t, b ? 0.5 : 0.05); } } }
  // Spielstand: Beschädigtes zeigt gleich seine Narben, an immer denselben Stellen
  alteNarben() {
    const w = this.world, N = w.N, cls = this.stage.walls?.cls; let n = 0; for (let i = 0; i < N * N && n < NMAX - 20; i++) { if (w.wk[i] < 2) continue; const m = w.wallHp(i), f = w.whp[i] / m; if (f > 0.985 || stufe(f) > 1) continue; const x = i % N, z = (i / N) | 0; let d = cls ? [0, 1, 2, 3].find(d => ((cls[i] >> (4 * d)) & 15) === 2) : undefined; if (d === undefined) d = [0, 1, 2, 3].find(d => this.offen(i, d)); if (d === undefined) continue;
      const S = this.schraeg(i), B = S && (this.stage.walls.dia[i] >> 6 & 7) === 2 ? 1 : -1, F = S ? [S.nx * B, 0, S.nz * B] : [DX[d], 0, DZ[d]], [ox, oz, tx, tz] = S ? [S.mx + F[0] * (Math.SQRT1_2 - IN), S.mz + F[2] * (Math.SQRT1_2 - IN), S.lx, S.lz] : [x + 0.5 + DX[d] * (0.5 - IN), z + 0.5 + DZ[d] * (0.5 - IN), DZ[d], -DX[d]]; // Außenseite der schrägen Mauer: Kerbe (1) oder Ecke (-1)
      const k = 1 + floor(2.99 * hash2(x, z, 41) * (f > 0.8 ? 0.4 : 1)); for (let j = 0; j < k && n < NMAX - 20; j++) { const W = hash2(x + j * 7, z, 43) < 0.34 && f < 0.8 ? WUCHT.boulder : WUCHT.stone, s = (hash2(x, z + j * 5, 45) - 0.5) * 0.7, g = this.H(ox + F[0] * 0.6, oz + F[2] * 0.6), y = lerp(g + 0.8, w.top[i] - 0.55, hash2(x + j, z + j * 3, 47)), X = ox + tx * s, Z = oz + tz * s, m = this.stage.walls?.linie?.has(i) && this.mauer(i, X + F[0] * 1.1, y, Z + F[2] * 1.1, X - F[0] * 0.4, y, Z - F[2] * 0.4); if (this.narbe({ art: 'mauer', k: i, x: X, z: Z, n: F, ...(m || {}), y, stoff: 1, T: w.top[i], wk: w.wk[i], ziegel: ZIEGEL.has(w.pl[w.wown[i]]?.bauweise) }, W, { alt: 9, zuf: hash2(x + j, z, 49), g: 0.85 + 0.3 * hash2(z, x + j, 51) })) n++; } }
    for (const b of w.blds) { const D = BLD[b.t]; if (!(D.tower || D.gate) || (D.cost?.stone || 0) < 9 || b.hp > b.mhp * 0.985 || b.prog < 1) continue; const k = min(8, Math.ceil((1 - b.hp / b.mhp) * 9)); for (let j = 0; j < k * 2 && j < 12 && n < NMAX - 20; j++) { const a = TAU * hash2(b.id, j, 53), y = b.y + lerp(1.2, hoch(b) - 1.3, hash2(j, b.id, 55)), R = 5.5, h = this.bau(b, b.cx + cos(a) * R + rs(0), y, b.cz + sin(a) * R, b.cx, y, b.cz); if (!h || h.stoff !== 1 || abs(h.n[1]) > 0.2) continue; if (this.narbe(h, hash2(j, b.id, 57) < 0.4 ? WUCHT.boulder : WUCHT.stone, { alt: 9, zuf: hash2(b.id, j, 59), g: 1 })) n++; } }
  }

  // Strahlnetze der vorhandenen Bauten und Geräte einzeln vorbereiten, damit der erste Treffer nicht hakt
  vorarbeit() { const w = this.world, L = w.blds, n = L.length; for (let i = 0; i < n; i++) { const b = L[(i + this.runde) % n]; if (b.att) continue; const q = this.B.record(b).q; if (!NETZE.has(q.key)) { netz(q.key, q.geo); return; } } const G = this.stage.siege?.G; if (G) for (const k in GERAET) if (!NETZE.has('geraet:' + k)) { const g = G.get(GERAET[k]); if (g) { netz('geraet:' + k, g.src); return; } } }

  // ---------- Bild ----------
  update(dt, Tk, view, cam) {
    const f = this.fx; this.rucke(dt, view, cam); this.T = Tk; this.runde++; if (this.runde % 20 === 3) this.vorarbeit(); this.bewege(dt); this.liegendes(); if (this.anTeil.size) this.mitfahren(); this.neigen(); if (this.runde % 8 === 0) { this.narben.raum(f.t); this.pruefe(); } if (this.runde % 24 === 0) this.pfeile.raum(f.t); this.narben.fertig(); this.pfeile.fertig();
  }
}
