// Einsturz: Türme neigen sich, brechen und stürzen, Mauerkacheln sacken weg, Häuser klappen zusammen. Baustein der Belagerung (Vertrag: docs/BELAGERUNG.md, Zerlegung in Brocken: sturm-bruch.js).
// Uhr jedes Falls: t = 0 beim Ereignis, T = 0,3 + 0,48·√h ist der Aufschlag. Auf T sitzen Staubwalze, Kamerastoß und die liegenden Brocken, bei 0 nur Ruck, Knacken und Fugenstaub.
// Bis zum Zerfall folgen alle Brocken einer gemeinsamen Bewegung (stil.gruppe), ab z.los fliegt jeder für sich auf einer vorausberechneten Wurfbahn: Landeort, Lage und Drehung stehen beim Ablösen fest, deshalb hüpft und schwebt nichts.
// Gezeichnet wird je Fall genau ein Netz. Die Lage der Brocken (drei Matrixzeilen je Brocken) steht in einer kleinen Datentextur, alle Fälle teilen sich Material und Shader.
// Aufbau: 1. Material und Netze  2. Fall und Wurfbahn  3. Staub  4. Stile: Turm, Mauer, Palisade, Haus, Mast, flach  5. Splitter  6. Modul  7. Schieflage
import { gestein } from './sturm-farben.js';
import { hoch } from './masse.js';
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, attribute, textureLoad, ivec2, vec3, vec4, dot, normalize, sin as tsin, positionGeometry, normalGeometry, normalLocal } from '../../lib/three.tsl.js';
import { makeBuildMaterial } from './material.js';
import { U } from './atmos.js';
import { FX } from './fx.js';
import { Brueckenfall, loeschwasser } from './bridge-fall.js';
import { teamRGB } from './buildings.js';
import { FUSS } from './models/burg.js';
import { steinern } from './models/kern.js';
import { BLD } from '../data/buildings.js';
import { nachschlag } from '../data/turmformen.js';
import { fallrichtung, schuttAt } from '../sim/bresche.js';
import { hash2 } from '../core/rng.js';
import { zerlege, quelle, kachel, ganz, leer, splittersatz, planBurg, planMauer, planPalisade, planHaus, planMast, MAXZ, ART } from './sturm-bruch.js';

const { min, max, abs, floor, round, sqrt, hypot, sin, cos, atan2, exp, sign, PI } = Math, TAU = PI * 2, G = 9, ZEILEN = 48, DEG = PI / 180, SCHIEF = 0.35;
const kl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), weich = (a, b, x) => { const t = kl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, h2 = hash2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _v = V(), _w = V(), _p0 = V(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), OBEN = V(0, 1, 0), NULLM = new THREE.Matrix4().makeScale(0, 0, 0), DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0];

// ==================== 1. Material und Netze ====================
// Bausteinmaterial mit eigener Lage: Zeile des Falls + Nummer des Brockens -> drei Matrixzeilen
function stoff(tex) {
  const m = makeBuildMaterial({ instanced: true, mask: false }); m.name = 'einsturz'; m.positionNode = Fn(() => {
    const x = attribute('zelle', 'vec4').x.mul(255).add(0.5).floor().mul(3).toInt().toVar(), y = attribute('iZeile', 'float').add(0.5).toInt().toVar(), a = textureLoad(tex, ivec2(x, y)).toVar(), b = textureLoad(tex, ivec2(x.add(1), y)).toVar(), c = textureLoad(tex, ivec2(x.add(2), y)).toVar(), g = vec4(positionGeometry, 1), n = normalGeometry;
    normalLocal.assign(normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)))); const p = vec3(dot(a, g), dot(b, g), dot(c, g)).toVar(), s = attribute('aux', 'vec4').z, ph = positionGeometry.x.add(positionGeometry.z).mul(5).sub(U.time.mul(U.wind.z.mul(2.2).add(2)));
    p.addAssign(vec3(tsin(ph.mul(0.9)).mul(0.03), tsin(ph.add(1.3)).mul(0.05), tsin(ph).mul(0.16)).mul(s)); return p; // Fahnen wehen weiter
  })(); return m;
}
class Leib { // ein Netz aus dem Vorrat mit eigener Zeile in der Bewegungstextur
  constructor(M, zeile) { this.M = M; this.zeile = zeile; this.o = zeile * MAXZ * 12; this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(8), 8, 1); this.buf.array[3] = zeile; this.eigen = false; const e = this.mesh = new THREE.Mesh(this.huelle(M.leer), M.mat); e.name = 'einsturz'; e.frustumCulled = false; e.matrixAutoUpdate = false; e.castShadow = e.receiveShadow = true; M.root.add(e); this.frei = true; }
  huelle(g) { const h = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color', 'aux', 'zelle']) h.setAttribute(k, g.attributes[k]); h.setAttribute('iTeam', new THREE.InterleavedBufferAttribute(this.buf, 3, 0)); h.setAttribute('iZeile', new THREE.InterleavedBufferAttribute(this.buf, 1, 3)); h.setAttribute('iState', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); h.instanceCount = 1; return h; }
  kleid(g, eigen) { const alt = this.mesh.geometry; this.mesh.geometry = this.huelle(g); if (this.eigen) alt.dispose(); this.eigen = !!eigen; } // eigen: die Ecken gehören nur diesem Fall und werden mit ihm freigegeben
  farbe(t, dmg, rnd) { const a = this.buf.array; a[0] = t[0]; a[1] = t[1]; a[2] = t[2]; a[4] = 1; a[5] = dmg; a[6] = 0; a[7] = rnd; this.buf.needsUpdate = true; }
  // Brocken i: Mitte c (Modell) liegt an p, gedreht um q, vorher gestreckt um s; c0, s0 = Drehung des Baus um die Hochachse
  setz(i, c, p, q, s, c0, s0) {
    const T = this.M.T, o = this.o + i * 12, x = q.x, y = q.y, z = q.z, w = q.w, a = (1 - 2 * (y * y + z * z)) * s.x, b = 2 * (x * y - z * w) * s.y, d = 2 * (x * z + y * w) * s.z, e = 2 * (x * y + z * w) * s.x, f = (1 - 2 * (x * x + z * z)) * s.y, g = 2 * (y * z - x * w) * s.z, h = 2 * (x * z - y * w) * s.x, j = 2 * (y * z + x * w) * s.y, k = (1 - 2 * (x * x + y * y)) * s.z;
    const A = a * c0 - d * s0, B = a * s0 + d * c0, C = e * c0 - g * s0, D = e * s0 + g * c0, E = h * c0 - k * s0, F = h * s0 + k * c0; T[o] = A; T[o + 1] = b; T[o + 2] = B; T[o + 3] = p.x - A * c[0] - b * c[1] - B * c[2]; T[o + 4] = C; T[o + 5] = f; T[o + 6] = D; T[o + 7] = p.y - C * c[0] - f * c[1] - D * c[2]; T[o + 8] = E; T[o + 9] = j; T[o + 10] = F; T[o + 11] = p.z - E * c[0] - j * c[1] - F * c[2];
  }
  weg(i) { this.M.T.fill(0, this.o + i * 12, this.o + i * 12 + 12); }
  leeren() { this.M.T.fill(0, this.o, this.o + MAXZ * 12); }
}

// ==================== 2. Fall und Wurfbahn ====================
// Jeder Brocken: p Mitte, q Drehung, s Streckung; los = Zeitpunkt des Ablösens; f = Flug, sobald er fliegt; a = Lage längs der Fallrichtung, r und rx, rz = Lage zur Mitte
class Fall {
  constructor(M, o) { this.M = M; this.t = 0; this.Z = []; this.landet = []; this.takt = 0; this.lx = this.lz = 0; this.yaw = 0; this.riss = 0; Object.assign(this, o); this.c0 = cos(this.yaw); this.s0 = sin(this.yaw); this.achse = V(this.uz, 0, -this.ux); }
  welt(c, aus) { return aus.set(this.cx + c[0] * this.c0 + c[2] * this.s0, this.y + c[1] * (this.sy ?? 1), this.cz - c[0] * this.s0 + c[2] * this.c0); }
  teil(z, i) { const w = this.welt(z.c, V()), rx = w.x - this.cx, rz = w.z - this.cz, r = hypot(rx, rz) || 1; return { z, i, w, a: rx * this.ux + rz * this.uz, r, rx: rx / r, rz: rz / r, p: V(), q: new THREE.Quaternion(), s: V(1, 1, 1), los: 99, f: null, k: h2(i, this.id, 501), k2: h2(i, this.id, 503) }; }
  kleide(B) { this.B = B; this.L.kleid(B.g, this.eigen); this.L.leeren(); this.Z = B.Z.map((z, i) => this.teil(z, i)); for (const z of this.Z) { const M = this.teile?.[z.z.teil]; if (!M) continue; z.w.fromArray(z.z.c).applyMatrix4(M); z.q0 = new THREE.Quaternion().setFromRotationMatrix(M).multiply(_q.setFromAxisAngle(OBEN, -this.yaw)); } this.stil.anfang?.(this); } // Zerlegung ist da: aus einem Stück werden Brocken
  // Punkt am Grundriss in Richtung a mit Normale nach außen
  rand(a) { const x = sin(a), z = cos(a); if (this.rund) return [this.cx + x * this.R, this.cz + z * this.R, x, z]; const k = min(this.w / 2 / (abs(x) || 1e-6), this.d / 2 / (abs(z) || 1e-6)), qx = abs(x) * this.d > abs(z) * this.w; return [this.cx + x * k, this.cz + z * k, qx ? sign(x) : 0, qx ? 0 : sign(z)]; }
  lage(z, t) { if (z.f && t >= z.f.t) return flug(this, z, t); this.stil.gruppe(this, z, t); if (z.q0) z.q.multiply(z.q0); }
}
// So weit ist der Schuttberg zur Zeit t gewachsen (Baustein SCHUTT: Beginn 0,35 s, Dauer 1 s, dieselbe Kurve)
const berg = t => { const p = kl(t - 0.35) ** 2; return p * p * (3 - 2 * p); }, drehY = (v, c, s) => { const x = v.x; v.x = x * c + v.z * s; v.z = -x * s + v.z * c; return v; };

// Ablösen: Wurfbahn mit den Geschwindigkeiten des Verbands. Landeort frei suchen, Drehwinkel so wählen, dass der Brocken flach aufliegt
// o: vx, vy, vz zusätzliche Geschwindigkeit, streu Maß der Streuung, winkel Drehung, achse Drehachse, ein wie tief er einsinkt, hop Nachsetzen
function abloesen(F, z, t, o = {}) {
  const e = 0.02, M = F.M, w = M.c.world, grund = F.ruht ? (x, z) => M.c.heightAt(x, z) : (x, z, t) => M.grund(x, z, t), gr = z.z.gr, r = k => h2(z.i + (z.nr || 0) * 97, k, F.id) - 0.5; F.lage(z, t - e); _p0.copy(z.p); F.lage(z, t); const f = { t, p: z.p.clone(), q: z.q.clone(), s: z.s.clone(), v: V((z.p.x - _p0.x) / e, (z.p.y - _p0.y) / e, (z.p.z - _p0.z) / e), g: G }, A = f.achse = o.achse ? o.achse.clone() : V(F.achse.x + r(7) * 1.1, r(11) * 0.9, F.achse.z + r(9) * 1.1).normalize(), st = (o.streu ?? 1) * kl(1.5 - gr * 0.42, 0.55, 1.5);
  f.v.x += (z.rx * 1.3 + r(3) * 2.4 + F.ux * 0.3) * st + (o.vx || 0); f.v.z += (z.rz * 1.3 + r(5) * 2.4 + F.uz * 0.3) * st + (o.vz || 0); f.v.y += (o.vy || 0) + r(13) * 1.2 * st;
  // Drehwinkel: große Brocken träge, kleine höchstens gut eine Umdrehung. Gesucht ist die Lage mit dem tiefsten Schwerpunkt
  const S = z.z.S, P = f.P = new Float32Array(78), tief = a => { _q.setFromAxisAngle(A, a).multiply(f.q); let m = 1e9; for (let j = 0; j < 78; j += 3) { _v.set(S[j] * f.s.x, S[j + 1] * f.s.y, S[j + 2] * f.s.z); drehY(_v, F.c0, F.s0).applyQuaternion(_q); P[j] = _v.x; P[j + 1] = _v.y; P[j + 2] = _v.z; if (_v.y < m) m = _v.y; } return -m; };
  const lege = wm => { let b = 1e9; if (o.genau) f.w = wm; else for (let k = 0; k < 9; k++) { const a = wm * (0.6 + 0.4 * k / 8), h = tief(a); if (h < b - 0.015) { b = h; f.w = a; } } f.tief = tief(f.w); f.ein = o.ein ?? min(f.tief * 0.4, 0.06 + 0.12 * z.k); }, auflage = (x, w, t) => { let m = -1e9; for (let j = 0; j < 78; j += 3) { const h = grund(x + P[j], w + P[j + 2], t) - P[j + 1]; if (h > m) m = h; } return m - f.ein; }; // Höhe der Mitte, bei der die erste Ecke den Boden berührt
  lege(min(7.3, o.winkel ?? kl(4 / max(0.55, gr), 0.8, 7.2) * (0.62 + 0.5 * z.k2))); const x0 = f.p.x, y0 = f.p.y, z0 = f.p.z, vx = f.v.x, vy = f.v.y, vz = f.v.z, dauer = b => kl((vy + sqrt(max(0, vy * vy + 2 * G * (y0 - b)))) / G, 0.03, 3); let ok = false; for (let k = 0; k < 8 && !ok; k++) {
    const m = [1, 0.8, 1.15, 0.6, 0.6, 0.3, 0.12, 0][k], dr = [0, 0.5, -0.5, 0.9, -0.9, 0.3, 0, 0][k], c = cos(dr), s = sin(dr); f.v.x = (vx * c + vz * s) * m; f.v.z = (vz * c - vx * s) * m; const heim = () => { if (k === 7 && !F.vorrat) { f.v.x = (F.cx + F.ux * F.R * 0.7 * z.k - x0) / f.d; f.v.z = (F.cz + F.uz * F.R * 0.7 * z.k - z0) / f.d; } }; // letzter Ausweg: in den eigenen Grundriss
    f.d = 0.4; for (let j = 0; j < 4; j++) { heim(); f.d = dauer(grund(x0 + f.v.x * f.d, z0 + f.v.z * f.d, t + f.d) + f.tief - f.ein); } heim(); f.y1 = auflage(x0 + f.v.x * f.d, z0 + f.v.z * f.d, t + f.d); f.d = dauer(f.y1); heim(); ok = k === 7 || bahnfrei(w, x0, y0, z0, f, f.tief, o.eigen);
  }
  if (f.d < 0.3) { const n = 0.3 + 0.12 * z.k; f.v.x *= f.d / n; f.v.z *= f.d / n; f.d = n; f.v.y = min(0, vy); } else f.v.y = vy; const lim = (gr > 1 ? 4.4 : gr > 0.6 ? 8 : 13) * f.d; if (f.w > lim && !o.winkel) lege(lim); // kaum Fallhöhe: kippt und rutscht nur noch
  f.x1 = x0 + f.v.x * f.d; f.z1 = z0 + f.v.z * f.d; f.y1 = min(auflage(f.x1, f.z1, t + f.d), y0 + max(0, vy) * 0.1 - 0.01); f.v.y = max(f.v.y, (f.y1 - y0) / f.d); f.g = 2 * (y0 + f.v.y * f.d - f.y1) / (f.d * f.d); // setzt genau zur Zeit d auf
  const l = hypot(f.v.x, f.v.z), rut = min(0.3, l * 0.06) / (l || 1); f.sx = f.v.x * rut; f.sz = f.v.z * rut; f.hop = o.hop ?? kl(0.1 - gr * 0.05, 0.015, 0.09); if (!bahnfrei(w, f.x1 + f.sx, f.y1, f.z1 + f.sz, null, f.tief)) f.sx = f.sz = 0; z.f = f; z.unten = 0; F.lage(z, t); return f;
}
// liegt der Landeort frei, und streift die Bahn keine stehende Mauer? eigen: der Bau, aus dem das Stück stammt, zählt erst am Landeort
function bahnfrei(w, x, y, z, f, r, eigen = 0) {
  const q = min(0.55, r * 0.8), zu = (X, Y, Q, id) => { for (const [a, b] of [[0, 0], [q, 0], [-q, 0], [0, q], [0, -q]]) { const i = floor(X + a), j = floor(Q + b); if (!w.inside(i, j, 1)) return true; const n = j * w.N + i; if (w.wk[n] && Y - r < w.top[n] + 0.5) return true; const h = w.occ[n] && w.occ[n] !== id && w.bld(w.occ[n]); if (h && Y - r < h.y + 2.5) return true; } return false; };
  if (!f) return !zu(x, y, z, 0); for (const k of [0.45, 0.75, 1]) { const t = f.d * k; if (zu(x + f.v.x * t, y + f.v.y * t - G / 2 * t * t, z + f.v.z * t, k < 1 ? eigen : 0)) return false; } return true;
}
function flug(F, z, t) {
  const f = z.f, a = t - f.t, u = min(1, a / f.d); z.s.copy(f.s);
  if (u < 1) { z.p.set(f.p.x + f.v.x * a, f.p.y + f.v.y * a - f.g / 2 * a * a, f.p.z + f.v.z * a); z.q.setFromAxisAngle(f.achse, f.w * u).multiply(f.q); return; }
  const n = a - f.d, k = 1 - exp(-7 * n), hp = n < 0.2 ? f.hop * 4 * (n / 0.2) * (1 - n / 0.2) : 0, wa = 0.07 * kl(1.3 - z.z.gr * 0.5, 0.25, 1) * exp(-9 * n) * sin(26 * n); z.p.set(f.x1 + f.sx * k, f.y1 + hp - 0.04 * k, f.z1 + f.sz * k); z.q.setFromAxisAngle(f.achse, f.w + wa).multiply(f.q); if (!z.unten) { z.unten = 1; F.landet.push(z); }
  sinken(F, z, t, f.tief * 2 - f.ein + 0.12);
}
function sinken(F, z, t, tief) { const W = z.weg ?? F.weg, e = weich(W - 0.95 + 0.3 * z.k, W - 0.05, t); if (e > 0) { z.p.y -= e * tief; z.s.multiplyScalar(1 - 0.3 * e); } } // versinkt im wachsenden Schuttberg

// ==================== 3. Staub: heller Kalk, am Boden rollend, je Wolke höchstens 0,55 deckend. Trümmer bleiben darin als Umriss lesbar ====================
let ART_ = null; // Bauweise des Baus, der gerade staubt (sturm-farben.js). Alle Wolken entstehen sofort, nichts läuft nach
const { rnd, rs, rr } = FX, KALK = FX.mixc(FX.C.stone, FX.C.pale, 0.1).map(v => v * 0.9), KALK2 = FX.mixc(FX.C.dust, FX.C.pale, 0.1).map(v => v * 0.88), LEHM = FX.mixc(FX.C.wood, FX.C.stone, 0.3), ton = (f, holz) => (holz ? f.dunkel(f.snowy(LEHM, 0.2), FX.C.dustS) : rnd() < 0.6 ? f.dunkel(f.snowy(ART_?.KALK || KALK, 0.1), FX.C.stoneS) : f.dunkel(f.snowy(ART_?.KALKD || KALK2, 0.2), FX.C.dustS)), mal = (f, n) => max(1, round(n * 0.85 * min(1.15, f.density)));
const wolke = (f, x, y, z, vx, vy, vz, sek, g0, g1, a, h, auf = 0.1) => { const o = f.p(FX.T.dust, x, y, z, vx, vy, vz, sek, g0, g1 * 1.12, ton(f, h), a * 0.82 * f.dry); f.F[o + FX.RISE] = auf; return o; };
// weicher Schleier zwischen den Ballen, hält die Walze zusammen
const schleier = (f, x, y, z, vx, vy, vz, sek, g0, g1, a, h) => { const o = f.p(FX.T.haze, x, y, z, vx, vy, vz, sek, g0, g1, ton(f, h), a * f.dry); f.F[o + FX.RISE] = 0.12; };
// Strahl aus einer Fuge: kurzer Stoß nach außen
const strahl = (f, x, y, z, nx, nz, k, h) => { for (let i = mal(f, 10 * k); i > 0; i--) { const v = rr(0.8, 4.4) * k; wolke(f, x + rs(0.06), y + rs(0.14), z + rs(0.06), nx * v + rs(0.35), rr(-0.4, 0.4), nz * v + rs(0.35), rr(0.8, 1.6), 0.13 * k, rr(0.38, 0.7) * k, 0.52, h, -0.1); } if (rnd() < 0.6) FX.bits(f, h ? FX.T.chip : FX.T.shard, x + nx * 0.06, y, z + nz * 0.06, 2, 1.3, 0.05, h ? FX.WOODS : FX.ROCKS); };
// Ring am Fuß: deckt den Sprung der Bodenhöhe
const fussstaub = (F, n, k = 1) => { const f = F.M.fx; for (let i = mal(f, n * 1.5); i > 0; i--) { const [x, z, nx, nz] = F.rand(rnd() * TAU), v = rr(0.5, 1.9) * k; wolke(f, x + nx * 0.15, F.M.c.heightAt(x, z) + rr(0.08, 0.34), z + nz * 0.15, nx * v, rr(0.05, 0.5), nz * v, rr(1.5, 2.6), 0.42 * k, rr(0.85, 1.35) * k, 0.5, F.holz, 0.06); } };
// Staubwalze beim Aufschlag: rollt vom Rand des Haufens nach außen und bleibt als niedriger Kragen liegen. Lange Lebenszeit hält die Ballen dicht, zusammen lesen sie sich als eine Wolke
const walze = (F, n, weit, k, vor = 0.3) => {
  const f = F.M.fx, H = F.M.c.heightAt, X = F.cx + F.ux * F.h * vor, Zz = F.cz + F.uz * F.h * vor; for (let i = 0, m = mal(f, n * 2.2); i < m; i++) {
    const a = TAU * (i + rnd()) / m, nx = sin(a), nz = cos(a), q = nx * F.ux + nz * F.uz, r = F.R * rr(0.85, 1.45), x = X + nx * r, z = Zz + nz * r, y = H(x, z), v = weit * 2 * (0.8 + 0.3 * q) * (i % 3 ? rr(0.72, 1.12) : rr(0.25, 0.7)); // zwei Fronten: eine läuft voraus, eine bleibt am Haufen
    wolke(f, x, y + rr(0.12, 0.45) * k, z, nx * v, rr(0.1, 0.8), nz * v, rr(2.6, 4.6), 0.55 * k, rr(1.3, 2.0) * k, i % 3 ? 0.52 : 0.6, F.holz, rr(0.03, 0.12)); if (i % 2) schleier(f, x, y + 0.4 * k, z, nx * v * 0.42, 0.25, nz * v * 0.42, rr(1.8, 3.0), 1.2 * k, rr(2.0, 2.8) * k, 0.5, F.holz);
  }
};
// dünne Säule als Fernsignal, 5 bis 7 hoch, zieht mit dem Wind ab. Die Quelle versiegt über drei Sekunden
const saeule = (F, k) => { const f = F.M.fx, x = F.cx + F.ux * F.h * 0.2 + rs(F.R * 0.5), z = F.cz + F.uz * F.h * 0.2 + rs(F.R * 0.5), o = f.p(FX.T.smoke, x, F.M.c.heightAt(x, z) + rr(0.3, 0.9), z, rs(0.25), rr(2.2, 4.2) * k, rs(0.25), rr(5, 7.6), rr(0.42, 0.62) * k, rr(1.4, 2.2) * k, ton(f, F.holz), 0.34); f.F[o + FX.RISE] = rr(0.5, 0.9) * k; };
const nachstaub = (F, dt, rate, k) => { const e = (F.t - F.T - 0.3) / 2.9; if (e < 0 || e > 1) return; for (F.b = (F.b || 0) + dt * rate * (1 - 0.8 * e) * F.M.fx.density; F.b > 1; F.b--) { if (rnd() < 0.8) saeule(F, k); if (e > 0.45) continue; const x = F.cx + F.ux * F.h * 0.25 + rs(F.R * 1.3), z = F.cz + F.uz * F.h * 0.25 + rs(F.R * 1.3); wolke(F.M.fx, x, F.M.c.heightAt(x, z) + 0.2, z, rs(0.7), rr(0.1, 0.5), rs(0.7), rr(2.0, 3.4), 0.6 * k, rr(1.2, 1.7) * k, 0.38, F.holz, 0.08); } };
// ein Brocken schlägt auf: Staubring, Splitter, bei großen ein paar Steine
function aufschlag(F, z, f0 = z.f) {
  const f = F.M.fx, g = z.z.gr, x = f0.x1, w = f0.z1, y = f0.y1 - f0.tief + f0.ein, n = mal(f, g > 1 ? 5 : g > 0.45 ? 2 : 1), h = F.holz; if (!f.sees(x, y, w, 3)) return; for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = rr(0.7, 2.0) * min(1.5, 0.6 + g * 0.5); wolke(f, x + sin(a) * g * 0.35, y + 0.08, w + cos(a) * g * 0.35, sin(a) * v, rr(0.15, 0.8), cos(a) * v, rr(1.1, 2.1), 0.16 + 0.12 * g, rr(0.42, 0.7) * (0.6 + 0.35 * g), 0.44, h, 0.06); }
  FX.bits(f, h ? FX.T.chip : FX.T.shard, x, y + 0.12, w, g > 1 ? 4 : 1, 1.9, 0.055, h ? FX.WOODS : FX.ROCKS); if (g > 1.1 && !h && f.bodies.length < 220) for (let i = 0; i < 2; i++) { const q = rr(0.05, 0.11); f.debris('rock', x + rs(g * 0.4), y + 0.15, w + rs(g * 0.4), rs(1.6), rr(0.6, 1.7), rs(1.6), [q * 1.2, q * 0.8, q], FX.pick(FX.ROCKS), rr(2.2, 3.6)); }
}
const VOR = { collapse: 0.4, stone_fall: 0.1, raze: 0.15 }; // so viel früher als der Aufschlag beginnen die Töne
const klang = (F, id, vol, rate) => F.M.c.stage.game?.audio?.play?.(id, { x: F.cx, z: F.cz, vol, rate });
const dran = (F, n) => { if (F.takt > n) return false; F.takt = n + 1; return true; };

// ==================== 4. Stile ====================
// uhr: Zeiten festlegen, anfang: Ablösezeiten je Brocken, gruppe: gemeinsame Bewegung, loesen: Wurf eines Brockens, ablauf: Staub, Stoß und Ton
const risse = (F, z, r) => { if (!(r > 0)) return; const m = (0.03 + 0.08 * z.k) * r; _v.set(z.rx * m, (z.k2 - 0.6) * m * 0.7, z.rz * m).applyQuaternion(z.q); z.p.add(_v); _r.setFromAxisAngle(_w.set(z.k - 0.5, 0.4 * (z.k2 - 0.5), z.k2 - 0.5).normalize(), 0.07 * r * (z.k - 0.3)); z.q.premultiply(_r); }; // Risse öffnen sich
const TURM = { // Ruck, Kippen mit gestauchtem Fuß, Zerfall
  uhr(F) { F.h3 = F.plan.fuss; F.t1 = 0.22; F.t2 = F.T - 0.52 - (F.nach || 0); F.ap = F.R * 0.35; F.D = 0.62 * F.h3; F.th = (F.breit ? 11 : 18) * DEG; F.weg = F.T + 1.6; },
  anfang(F) {
    const T = F.plan.T; for (const z of F.Z) { if (z.f) continue; const a = z.z.art, o = z.z.c[1] / T; z.los = a === ART.FUSS ? 99 : a === ART.BLOCK ? F.t2 - 0.1 * kl(z.a / F.R) - 0.1 * (1 - o) + 0.16 * z.k : a === ART.FAHNE ? F.t2 - 0.12 : a === ART.STEIN ? (z.i % 3 ? F.t2 - 0.05 + 0.2 * z.k : 0.42 + 0.5 * z.k) : F.t2 - 0.12 + 0.2 * z.k; if (a === ART.KRONE && z.k2 < (z.a > 0 ? 0.35 : 0.08)) z.los = 0.14 + 0.45 * z.k; }
  },
  // Bewegung des Verbands an der Stelle w (Welt): Ruck, dann Kippen um eine Achse unter der Fallseite, die mit in die Tiefe geht
  block(F, w, t, aus, q) {
    const j = weich(0, 0.1, t), d = F.t2 - F.t1, u = kl((t - F.t1) / d), v = max(0, t - F.t2) / d, zit = 0.0045 * weich(0, 0.06, t) * (1 - weich(0.2, 0.55, t)) * sin(t * 57), th = F.th * (u * u + v * 2), l = 1 - weich(0, 0.9, u), tx = F.lx * l + F.achse.x * (th + zit), tz = F.lz * l + F.achse.z * (th + zit), wi = hypot(tx, tz), D = F.D * (u ** 2.4 + v * 2.4) + 0.06 * j;
    if (wi > 1e-6) q.setFromAxisAngle(_w.set(tx / wi, 0, tz / wi), wi); else q.identity(); const px = F.cx + F.ux * F.ap, pz = F.cz + F.uz * F.ap, py = F.y + F.h3 * u; aus.set(w.x - px, w.y - py, w.z - pz).applyQuaternion(q); aus.x += px + F.ux * 0.04 * j; aus.y += py - D; aus.z += pz + F.uz * 0.04 * j;
  },
  gruppe(F, z, t) {
    const d = F.t2 - F.t1, u = kl((t - F.t1) / d), a = z.z.art; z.s.set(1, 1, 1);
    if (a === ART.FUSS) { // unteres Drittel: die Fallseite wird stärker gestaucht und beult aus, beim Zerfall drückt es die Last vollends auseinander
      const j = weich(0, 0.1, t), n = weich(F.t2, F.T, t), D = F.D * u ** 2.4 + 0.06 * j, H = max(0.42 * F.h3, F.h3 - D - max(-0.5 * F.h3, z.a - F.ap) * Math.tan(F.th * u * u)), s = min(1, H / F.h3) * (1 - 0.35 * n), k = 1 - s, ra = 0.46 * k + 0.35 * n + F.riss * 0.05 * (1 - u); z.s.y = s; z.q.setFromAxisAngle(_w.set(z.rz, 0, -z.rx), (0.42 * k + 0.25 * n) * (0.7 + 0.6 * z.k)); z.p.set(z.w.x + z.rx * ra + F.ux * (0.04 * j + 0.25 * k), F.y + (z.w.y - F.y) * s, z.w.z + z.rz * ra + F.uz * (0.04 * j + 0.25 * k)); sinken(F, z, t, z.z.h[1] * 2 * s); return;
    }
    this.block(F, z.w, t, z.p, z.q); if (a === ART.STEIN && !z.auf) { z.s.setScalar(0); return; } risse(F, z, max(F.riss, weich(0.5, 1, u)));
  },
  loesen(F, z, t) {
    const a = z.z.art; if (a === ART.STEIN) { z.auf = 1; const v = (0.8 + 1.6 * z.k) * (z.i % 3 ? 1 : 1.4); abloesen(F, z, t, { vx: (z.rx * 0.8 + F.ux * 0.5) * v, vz: (z.rz * 0.8 + F.uz * 0.5) * v, vy: 0.8 * z.k2 }); return; }
    abloesen(F, z, t, a === ART.FAHNE ? { winkel: 1.75, streu: 0.5, ein: 0.02 } : a === ART.KRONE && t < F.t2 - 0.2 ? { streu: 0.4 } : undefined);
  },
  ablauf(F, t, dt) {
    const f = F.M.fx, st = F.M.c.stage, w = atan2(F.ux, F.uz);
    if (dran(F, 0)) { st.shake(0.08, F.cx, F.cz); klang(F, 'crumble', 1, 0.8); for (let i = 0; i < 4; i++) { const [x, z, nx, nz] = F.rand(w + rs(1.1)); strahl(f, x, F.y + F.h * (0.12 + 0.17 * i + rs(0.05)), z, nx, nz, 1); } fussstaub(F, 9 + F.w * 1.6); }
    if (t > F.t1 && t < F.T) for (F.a = (F.a || 0) + dt * (22 + F.w * 9) * f.density * (0.4 + kl((t - F.t1) / 0.6)); F.a > 1; F.a--) { const [x, z, nx, nz] = F.rand(w + rs(1.5) * (rnd() < 0.7 ? 1 : 2)), v = rr(0.8, 2.8); wolke(f, x + nx * 0.1, F.M.c.heightAt(x, z) + rr(0.05, 0.8), z + nz * 0.1, nx * v, rr(-0.2, 0.6), nz * v, rr(1.3, 2.3), 0.34, rr(0.8, 1.3), 0.46, 0, 0.05); } // aus der gestauchten Zone pfeift Kalk
    if (t > F.T && dran(F, 1)) { walze(F, 12 + F.w * 1.4, 3.4, 1.1); st.shake(min(0.7, 0.25 + 0.05 * max(F.w, F.d)), F.cx, F.cz); klang(F, 'stone_hit', 1, 0.62); }
    nachstaub(F, dt, F.breit ? 15 : 10, F.breit ? 1.3 : 1.05);
  },
};

const MAUER = { // sackt weg, reißt der Länge nach auf: die äußere Schale fällt nach außen, die innere in den Hof
  uhr(F) { F.t2 = F.T - 0.56; F.sack = 0.35 * F.h / 3.2; F.weg = F.T + 1.6; },
  anfang(F) { for (const z of F.Z) { const a = z.z.art; z.qu = (z.w.x - F.cx) * F.nx + (z.w.z - F.cz) * F.nz; z.seite = z.qu >= -0.02 || !F.innen ? 1 : -1; if (!F.aussen) z.seite = F.innen ? -1 : 1; z.los = a === ART.FUSS ? 99 : a === ART.STEIN ? 0.24 + 0.4 * z.k : a === ART.KRONE ? F.t2 - 0.22 + 0.2 * z.k : a === ART.BALKEN ? F.t2 - 0.15 + 0.2 * z.k : F.t2 - 0.08 + 0.2 * z.k - 0.06 * (1 - z.z.c[1] / F.h); } },
  gruppe(F, z, t) {
    z.s.set(1, 1, 1); const a = z.z?.art; if (t <= 0) { z.p.copy(z.w); z.q.identity(); if (a === ART.STEIN) z.s.setScalar(0); return; } const u = kl(t / 0.32), S = F.sack * (u ** 1.7) + 0.55 * max(0, t - 0.32), zit = 0.02 * (1 - weich(0.1, 0.4, t)) * sin(t * 63), th = (z.seite ?? 0) * ((z.seite > 0 ? 13 : 10.5) * DEG * kl((t - 0.1) / (F.t2 - 0.1), 0, 1.5) ** 2) + zit;
    if (a === ART.FUSS) { const H = F.plan.fuss, s = kl((H - S * 0.9) / H, 0.35, 1) * (1 - 0.3 * weich(F.t2, F.T, t)), k = 1 - s; z.s.y = s; z.q.setFromAxisAngle(_w.set(F.nz, 0, -F.nx), 0.45 * k * z.seite); z.p.set(z.w.x + F.nx * z.seite * 0.4 * k, F.y + (z.w.y - F.y) * s, z.w.z + F.nz * z.seite * 0.4 * k); sinken(F, z, t, z.z.h[1] * 2 * s); return; }
    const q = z.seite ? 0.34 * z.seite : 0, px = F.cx + F.nx * q, pz = F.cz + F.nz * q; z.q.setFromAxisAngle(_w.set(F.nz, 0, -F.nx), th); z.p.set(z.w.x - px, z.w.y - F.y, z.w.z - pz).applyQuaternion(z.q); z.p.x += px; z.p.y += F.y - S; z.p.z += pz; if (a === ART.STEIN && !z.auf) { z.s.setScalar(0); return; } if (z.z) risse(F, z, 0.8 * weich(0.12, F.t2, t));
  },
  loesen(F, z, t) { const a = z.z.art, s = z.seite; z.auf = 1; const A = V(F.nz * s + (z.k - 0.5) * 0.9, (z.k2 - 0.5) * 0.7, -F.nx * s + (h2(z.i, 5, F.id) - 0.5) * 0.9).normalize(), v = a === ART.STEIN ? 0.4 + 1.1 * z.k : 0.05 + 0.3 * z.k; abloesen(F, z, t, { achse: A, streu: 0.38, vx: F.nx * s * v, vz: F.nz * s * v, vy: a === ART.STEIN ? 0.9 * z.k2 : 0 }); },
  ablauf(F, t, dt) {
    const f = F.M.fx, st = F.M.c.stage, n = F.zahl || 1, k = F.h > 2.4 ? 1 : 0.75, an = s => (s > 0 ? F.aussen : F.innen); if (t < 0) return;
    if (dran(F, 0)) { if (F.erster) { st.shake(0.06, F.cx, F.cz); klang(F, F.holz ? 'splinter' : 'crumble', 0.8, 0.9); } for (const s of [1, -1]) if (an(s)) for (let i = 0; i < 2; i++) strahl(f, F.cx + F.nx * 0.42 * s + F.nz * rs(0.4), F.y + F.h * rr(0.2, 0.8), F.cz + F.nz * 0.42 * s - F.nx * rs(0.4), F.nx * s, F.nz * s, 0.8 * k, F.holz); fussstaub(F, max(3, 8 / sqrt(n)), 0.85); }
    if (t > 0.1 && t < F.T) for (F.a = (F.a || 0) + dt * 16 / sqrt(n) * f.density; F.a > 1; F.a--) { const s = rnd() < 0.6 ? 1 : -1; if (!an(s)) continue; const x = F.cx + F.nx * 0.5 * s + F.nz * rs(0.5), z = F.cz + F.nz * 0.5 * s - F.nx * rs(0.5), v = rr(0.6, 1.9) * s; wolke(f, x, F.M.c.heightAt(x, z) + rr(0.05, 0.6), z, F.nx * v, rr(-0.1, 0.5), F.nz * v, rr(1.1, 1.9), 0.26, rr(0.55, 0.95), 0.44, F.holz, 0.05); }
    if (t > F.T && dran(F, 1)) { for (let i = 0, m = mal(f, 13 / n ** 0.55 * k); i < m; i++) { const s = rnd() < 0.62 ? 1 : -1; if (!an(s)) continue; const l = rs(0.9), x = F.cx + F.nx * 0.7 * s + F.nz * rs(0.5), z = F.cz + F.nz * 0.7 * s - F.nx * rs(0.5), v = rr(3.4, 6.4) * k; wolke(f, x, F.M.c.heightAt(x, z) + rr(0.1, 0.34), z, (F.nx * s + F.nz * l * 0.7) * v, rr(0.1, 0.6), (F.nz * s - F.nx * l * 0.7) * v, rr(2.2, 3.8), 0.48 * k, rr(0.95, 1.5) * k, 0.48, F.holz, rr(0.03, 0.12)); if (i % 2) schleier(f, x, F.M.c.heightAt(x, z) + 0.4, z, (F.nx * s + F.nz * l * 0.7) * v * 0.42, 0.25, (F.nz * s - F.nx * l * 0.7) * v * 0.42, rr(1.8, 2.8), 1.0 * k, rr(1.7, 2.4) * k, 0.45, F.holz); } if (F.haupt) { st.shake(min(0.6, (0.2 + 0.04 * (n - 1)) * k), F.cx, F.cz); klang(F, F.holz ? 'raze' : 'stone_hit', min(1, 0.7 + 0.06 * n), 0.74); } }
    nachstaub(F, dt, 5 / sqrt(n), 0.72);
  },
};

const PALISADE = { // die Stämme klappen einzeln um den Fuß, die Riegel fallen dazwischen
  uhr(F) { F.t2 = 0.3; F.weg = F.T + 1.7; },
  anfang(F) { for (const z of F.Z) { const s = F.aussen && (!F.innen || z.k < 0.68) ? 1 : -1, d = (z.k2 - 0.5) * 0.9, x = F.nx * s + F.nz * d, w = F.nz * s - F.nx * d, l = hypot(x, w); z.los = z.z.art === ART.STAMM ? 99 : 0.22 + 0.25 * z.k; z.hx = x / l; z.hz = w / l; z.t0 = 0.05 + 0.24 * z.k2; z.t1 = F.T - 0.04 + 0.12 * z.k; z.wi = (88 + 7 * z.k) * DEG; } },
  gruppe(F, z, t) { z.s.set(1, 1, 1); z.p.copy(z.w); z.q.identity(); if (!z.z || z.z.art !== ART.STAMM || t <= 0) return; klappe(F, z, t, z.w.x, F.y, z.w.z, 0.1); }, loesen(F, z, t) { abloesen(F, z, t, { streu: 0.6, winkel: 0.9 }); },
  ablauf(F, t, dt) { MAUER.ablauf(F, t, dt); },
};
// um eine Kante am Boden umklappen, Winkel wächst wie bei einem fallenden Brett; unten liegt es auf dem Schutt
function klappe(F, z, t, hx, hy, hz, dick) {
  const u = kl((t - z.t0) / (z.t1 - z.t0)), n = t - z.t1, w = z.wi * u ** 2.3 + (n > 0 ? 0.035 * exp(-10 * n) * sin(30 * n) : 0); z.q.setFromAxisAngle(_w.set(z.hz, 0, -z.hx), w); z.p.set(z.w.x - hx, z.w.y - hy, z.w.z - hz).applyQuaternion(z.q); z.p.x += hx; z.p.y += hy; z.p.z += hz; const b = F.M.c.heightAt(z.p.x, z.p.z) - F.M.boden(z.p.x, z.p.z); z.p.y += u ** 2 * (dick + b * berg(t) * 0.75);
  if (u >= 1 && !z.unten) { z.unten = 1; (F.klapp ||= []).push([z, { x1: z.p.x, z1: z.p.z, y1: z.p.y, tief: dick, ein: 0 }]); } sinken(F, z, t, dick * 2 + 0.3);
}

const HAUS = { // das Dach rutscht als Ganzes ab und bricht, die Wände klappen nach innen, Balken liegen kreuz und quer
  uhr(F) { F.t2 = min(0.55, F.T - 0.62); F.weg = F.T + 1.7; },
  anfang(F) {
    let x = 0, y = 0, w = 0, n = 0; for (const z of F.Z) if (z.z.art === ART.DACH) { x += z.w.x; y += z.w.y; w += z.w.z; n++; } F.dm = n ? V(x / n, y / n, w / n) : V(F.cx, F.y + F.h * 0.7, F.cz);
    for (const z of F.Z) { const a = z.z.art, c = z.z; if (a === ART.WAND) { let nx = c.nx * F.c0 + c.nz * F.s0, nz = -c.nx * F.s0 + c.nz * F.c0; if (c.fx === undefined && (z.w.x - F.cx) * nx + (z.w.z - F.cz) * nz < 0) { nx = -nx; nz = -nz; } const vor = nx * F.ux + nz * F.uz > 0.5 && z.k < 0.6; z.hx = vor ? nx : -nx; z.hz = vor ? nz : -nz; z.t0 = 0.16 + 0.16 * z.k; z.t1 = F.T + 0.02 + 0.12 * z.k2; z.wi = (80 + 12 * z.k2) * DEG; z.los = c.c[1] - c.h[1] > 0.9 || c.h[1] > 1.6 ? F.t2 - 0.1 + 0.22 * z.k : 99; } else z.los = a === ART.DACH ? F.t2 + 0.13 * z.k : a === ART.BALKEN ? F.t2 - 0.05 + 0.25 * z.k : a === ART.BODEN ? 99 : F.t2 + 0.2 * z.k; }
  },
  gruppe(F, z, t) {
    z.s.set(1, F.sy, 1); z.q.identity(); z.p.copy(z.w); if (t <= 0) return; const a = z.z?.art, zit = 0.012 * (1 - weich(0.15, 0.5, t)) * sin(t * 60 + (z.k || 0) * 3);
    if (a === ART.WAND) { if (z.los > 90) klappe(F, z, t, z.w.x, F.y, z.w.z, 0.07); else { const u = kl((t - 0.15) / (F.t2 - 0.1)); z.q.setFromAxisAngle(_w.set(z.hz, 0, -z.hx), 0.16 * u * u); z.p.x += zit + z.hx * 0.16 * u * u; z.p.z += zit * 0.7 + z.hz * 0.16 * u * u; z.p.y -= 0.12 * u * u; } return; }
    if (a === ART.BODEN) { const e = weich(F.T - 0.15, F.T + 0.7, t), scale = 1 - 0.85 * e; z.s.y *= scale; z.p.y = F.y + (z.w.y - F.y) * scale - 0.1 * e; return; }
    const u = kl(t / F.t2), v = max(0, t - F.t2) / F.t2, k = u * u + 2 * v, dm = F.dm || (F.dm = V(F.cx, F.y + F.h * 0.7, F.cz)); z.q.setFromAxisAngle(F.achse, 0.17 * k); z.p.sub(dm).applyQuaternion(z.q).add(dm); z.p.x += F.ux * 0.42 * k + zit; z.p.z += F.uz * 0.42 * k; z.p.y -= 0.36 * k; if (z.z) risse(F, z, 0.6 * weich(0.6, 1, u));
  },
  loesen(F, z, t) { const a = z.z.art; if (a === ART.BALKEN) return abloesen(F, z, t, { streu: 0.7, winkel: 0.5 + 1.1 * z.k2, ein: 0.02 }); if (a === ART.WAND) return abloesen(F, z, t, { achse: V(z.hz, (z.k - 0.5) * 0.4, -z.hx).normalize(), vx: z.hx * 0.7, vz: z.hz * 0.7, streu: 0.4, winkel: 0.9 + 0.7 * z.k }); const N = z.z.N, l = N && hypot(N[0], N[1], N[2]); if (a !== ART.DACH || !l || N[1] < 0.25 * l) return abloesen(F, z, t, { streu: 0.55 }); const n = drehY(V(N[0] / l, N[1] / l, N[2] / l), F.c0, F.s0).applyQuaternion(z.q), h = hypot(n.x, n.z) || 1, w = atan2(h, n.y); abloesen(F, z, t, { streu: 0.6, achse: V(-n.z / h, 0, n.x / h), winkel: max(0.05, w), genau: 1 }); }, // Dachstücke legen sich flach
  ablauf(F, t, dt) {
    const f = F.M.fx, st = F.M.c.stage, g = kl(max(F.w, F.d) / 5, 0.7, 1.7); if (dran(F, 0)) { st.shake(0.04, F.cx, F.cz); klang(F, F.stein ? 'crumble' : 'splinter', 0.9, 0.85); for (let i = 0; i < 4; i++) { const [x, z, nx, nz] = F.rand(rnd() * TAU); strahl(f, x, F.y + F.h * rr(0.35, 0.7), z, nx, nz, 0.6, 1); } fussstaub(F, 7 * g, 0.85); }
    if (t > 0.15 && t < F.T) for (F.a = (F.a || 0) + dt * 20 * g * f.density; F.a > 1; F.a--) { const x = F.cx + rs(F.w * 0.42), z = F.cz + rs(F.d * 0.42); wolke(f, x, F.y + rr(0.2, F.h * 0.6), z, rs(1.1), rr(-0.4, 0.5), rs(1.1), rr(1.2, 2.2), 0.3, rr(0.65, 1.1), 0.4, 1, 0.05); }
    if (F.brand && t > F.t2 * 0.6 && t < F.T + 0.5) for (F.e = (F.e || 0) + dt * 34 * f.density; F.e > 1; F.e--) { const x = F.cx + rs(F.w * 0.36), z = F.cz + rs(F.d * 0.36), y = F.y + rr(0.2, F.h * 0.5); if (rnd() < 0.6) FX.ember(f, x, y, z, 1.4); else FX.soot(f, x, y, z, 0.9); } // brennend: Funken stieben aus dem Dachstuhl
    if (t > F.T && dran(F, 1)) { if (F.brand) { for (let i = 0; i < 26; i++) FX.spark(f, F.cx + rs(F.w * 0.3), F.y + 0.5, F.cz + rs(F.d * 0.3), 3.2); f.pulse(F.cx, F.y + 1.1, F.cz, 70, 0.9); } walze(F, 8 * g + 2, 2.3 * min(1.2, g), 0.85, 0.1); st.shake(F.stein ? 0.24 * g : 0.12 * g, F.cx, F.cz); klang(F, 'raze', 0.9, 0.8); FX.bits(f, FX.T.chip, F.cx, F.y + 0.8, F.cz, 10, 3, 0.09, FX.WOODS); }
    nachstaub(F, dt, 5.5 * g, 0.8);
  },
};

const MAST = { // Holzturm, Holztor, Mast, Standbild: kippt starr über die Fußkante, dann knicken die Beine
  uhr(F) { F.t2 = F.T - 0.44; F.weg = F.T + 1.7; F.kip = (F.h > 3 ? 35 : 42) * DEG; F.ap = min(F.R, 0.95); },
  anfang(F) { for (const z of F.Z) { const a = z.z.art; z.los = a === ART.FUSS ? F.t2 - 0.02 + 0.14 * z.k : a === ART.FAHNE ? F.t2 - 0.08 : F.t2 + 0.13 * z.k; } },
  gruppe(F, z, t) { const u = kl((t - 0.08) / (F.t2 - 0.08)), v = max(0, t - F.t2) / (F.t2 - 0.08), th = F.kip * (u ** 2.2 + 2.2 * v) + 0.012 * (1 - weich(0.1, 0.4, t)) * sin(t * 50), px = F.cx + F.ux * F.ap, pz = F.cz + F.uz * F.ap; z.s.set(1, 1, 1); z.q.setFromAxisAngle(F.achse, th); z.p.set(z.w.x - px, z.w.y - F.y, z.w.z - pz).applyQuaternion(z.q); z.p.x += px; z.p.y += F.y - 0.05 * weich(0, 0.1, t); z.p.z += pz; if (z.z) risse(F, z, 0.5 * weich(0.75, 1, u)); },
  loesen(F, z, t) { const a = z.z.art; abloesen(F, z, t, a === ART.FUSS ? { streu: 0.8, winkel: 0.8 + 0.6 * z.k } : { streu: 0.7, winkel: 0.5 + 0.7 * z.k2 }); },
  ablauf(F, t, dt) {
    const f = F.M.fx, st = F.M.c.stage; if (dran(F, 0)) { fussstaub(F, 6, 0.7); klang(F, 'splinter', 0.9, 0.75); for (let i = 0; i < 2; i++) { const [x, z, nx, nz] = F.rand(rnd() * TAU); strahl(f, x, F.y + 0.3, z, nx, nz, 0.5, 1); } } if (t > F.t2 && dran(F, 1)) klang(F, 'splinter', 1, 0.9), FX.bits(f, FX.T.chip, F.cx, F.y + F.h * 0.25, F.cz, 12, 3, 0.09, FX.WOODS);
    if (t > F.T && dran(F, 2)) { walze(F, F.h > 3 ? 10 : 7, 2, 0.75, 0.6); st.shake(F.h > 4 ? 0.2 : 0.1, F.cx, F.cz); klang(F, 'raze', 0.9, 0.85); } nachstaub(F, dt, 3.5, 0.62);
  },
};
const FLACH = { // Beete, Teiche, Lagerplätze: nichts, was stürzen könnte. Es wird zertrümmert und verschwindet im Staub
  uhr(F) { F.weg = 1.1; }, gruppe(F, z, t) { const e = weich(0.05, 0.9, t); z.s.set(1, max(0.02, 1 - e), 1); z.q.identity(); z.p.copy(z.w); z.p.y -= 0.06 * e; },
  ablauf(F) { if (dran(F, 0)) { fussstaub(F, 8 + F.w * 1.5, 0.9); FX.bits(F.M.fx, FX.T.chip, F.cx, F.y + 0.4, F.cz, 10, 2.6, 0.08, FX.WOODS); F.M.c.stage.shake(0.06, F.cx, F.cz); } },
};
const STEHT = { // Schieflage: alles um den Fuß geneigt, dazu offene Fugen
  gruppe(F, z) { const a = z.z.art; z.s.set(1, 1, 1); if (a === ART.STEIN) { z.s.setScalar(0); return; } z.p.copy(z.w).applyMatrix4(F.M4); z.q.copy(F.Q4); if (a === ART.FUSS) { const m = F.riss * 0.05; z.p.x += z.rx * m; z.p.z += z.rz * m; } else risse(F, z, F.riss); },
  loesen(F, z, t, still) { const g = z.z.art === ART.BLOCK, v = g ? 3.4 : 0.6; abloesen(F, z, t, { streu: 0.3, vx: z.rx * v, vz: z.rz * v, eigen: F.id }); if (still) { z.f.t -= 9; z.unten = 1; } else if (g) { strahl(F.M.fx, z.p.x + z.rx * 0.5, z.p.y, z.p.z + z.rz * 0.5, z.rx, z.rz, 1.3, 0); F.M.c.stage.shake(0.1, F.cx, F.cz); klang(F, 'stone_fall', 0.7, 0.9); } },
};

// ==================== 5. Splitter: Quader und Zinnen, die ein Treffer aus Mauern und Türmen bricht. Ein fester Vorrat in einem einzigen Netz ====================
class Splitter {
  constructor(M) { const { g, Z } = splittersatz(); this.M = M; const F = this.F = new Fall(M, { id: 77, cx: 0, cz: 0, y: 0, ux: 0, uz: 1, w: 1, d: 1, h: 1, R: 0.5, holz: 0, vorrat: 1, ruht: 1, weg: 1e9, stil: { gruppe(F, z) { z.p.copy(z.w); z.q.identity(); z.s.set(1, 1, 1); } } }), L = F.L = this.L = M.leiber[0]; L.frei = false; L.kleid(g); F.Z = Z.map((z, i) => ({ ...F.teil(z, i), q0: new THREE.Quaternion(), nr: 0 })); L.farbe([1, 1, 1], 0, 0.5); this.aktiv = []; this.kopf = 0; }
  // ein Stück aus dem Vorrat an (x, y, z), fliegt nach außen (nx, nz) weg. gross: Zinnenstück
  wirf(x, y, z, nx, nz, gross, yaw, eigen) {
    const F = this.F, L = F.Z; let s = null; for (let i = 0; i < L.length && !s; i++) { const q = L[(this.kopf + i) % L.length]; if (!q.an && !!q.z.zinne === !!gross && !!q.z.ziegel === !!ART_?.ziegel) { s = q; this.kopf = (this.kopf + i + 1) % L.length; } } if (!s) return; s.an = 1; s.nr++; s.f = null; s.unten = 0; s.weg = undefined; s.w.set(x, y, z); s.q0.setFromAxisAngle(OBEN, yaw); s.rx = nx; s.rz = nz; s.k = rnd(); s.k2 = rnd(); F.achse.set(nz, 0, -nx); F.ux = nx; F.uz = nz;
    abloesen(F, s, F.t, { streu: 0.35, vx: nx * rr(0.6, 1.5), vz: nz * rr(0.6, 1.5), vy: rr(0.1, 0.9), winkel: gross ? 2.4 : rr(2, 6.5), eigen }); this.aktiv.push(s); this.L.mesh.visible = true;
  }
  mauer(e, w) {
    ART_ = gestein(w, w.wown[e.i]); const W = this.M.W, kan = d => (W?.cls?.[e.i] >> (4 * d)) & 15, dir = fallrichtung(w, e.x + 0.5, e.z + 0.5, w.wown[e.i]); let d = -1, b = -9; for (let k = 0; k < 4; k++) { const q = kan(k) === 2 ? 1 : kan(k) === 1 ? 0 : -3, v = q + 0.7 * (DX[k] * dir[0] + DZ[k] * dir[1]); if (v > b) { b = v; d = k; } } if (b < -1) return; const [X, Z, nx, nz] = W?.davor?.(e.x, e.z, e.x + DX[d], e.z + DZ[d], -0.5, [0, 0, 0, 0]) ?? [e.x + 0.5, e.z + 0.5, DX[d], DZ[d]], k = w.wk[e.i], T = w.top[e.i], n = 1 + e.st + (rnd() < 0.5 ? 1 : 0), yaw = atan2(nx, nz); // Mitte und Richtung der gezeichneten Mauer (mauer-wuchs.js)
    if (k === 1) { FX.bits(this.M.fx, FX.T.chip, X + nx * 0.2, T - 0.5, Z + nz * 0.2, 8, 2.4, 0.09, FX.WOODS); return; } for (let i = 0; i < n; i++) { const l = rs(0.42), z = k === 3 && i < e.st - 1, y = z ? T + 0.3 : T - rr(0.1, 1.3), q = z ? 0.34 : 0.5; this.wirf(X + nx * q + nz * l, y, Z + nz * q - nx * l, nx, nz, z, yaw + (z ? 0 : rs(0.3))); } strahl(this.M.fx, X + nx * 0.44, T - 0.6, Z + nz * 0.44, nx, nz, 0.8, 0);
  }
  turm(s, d) { ART_ = gestein(this.M.c.world, s.b.pl); const b = s.b, n = 1 + round(min(3, d * 40)), h = hoch(b), R = min(b.w, b.d) * 0.42 + 0.08; for (let i = 0; i < n; i++) { const a = atan2(s.ux, s.uz) + rs(0.8), m = b.t === 'towerRd' ? 1 : 1 / max(abs(sin(a)), abs(cos(a))); this.wirf(b.cx + sin(a) * R * m, b.y + h * rr(0.35, 0.85), b.cz + cos(a) * R * m, sin(a), cos(a), 0, a, b.id); } }
  update(dt) {
    const F = this.F, L = this.aktiv; if (!L.length) return false; F.t += dt; for (let i = L.length - 1; i >= 0; i--) { const z = L[i]; flug(F, z, F.t); if (z.unten) z.weg ??= F.t + 2.4 + 1.4 * z.k; if (z.weg && F.t > z.weg) { z.an = 0; this.L.weg(z.i); L.splice(i, 1); continue; } this.L.setz(z.i, z.z.c, z.p, z.q, z.s, 1, 0); }
    for (const z of F.landet) aufschlag(F, z); F.landet.length = 0; if (!L.length) this.L.mesh.visible = false; return true;
  }
}

// Grundriss des Kerns an schrägen Mauern (js/render/schraege.js): von Kantenmitte zu Kantenmitte, je 0,59 links und rechts der Mittellinie. Gerade Kacheln: null
const schraeg = c => { if (!(c & 7)) return null; const p = (c & 7) - 1, q = (p + 1) & 3; return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([s, t]) => [DX, DZ].map(D => (D[p] + D[q]) * (0.25 + 0.419 * t) + (D[q] - D[p]) * 0.25 * s)); };

// ==================== 6. Modul ====================
const MASTEN = new Set(['lookout', 'gateWood', 'statue', 'maypole', 'bannerpole', 'shrine', 'stocks', 'cage']);
export class Modul {
  constructor(c) {
    this.c = c; this.root = c.root; this.T = new Float32Array(MAXZ * 12 * ZEILEN); this.tex = new THREE.DataTexture(this.T, MAXZ * 3, ZEILEN, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.mat = stoff(this.tex); this.leer = leer(); this.leiber = []; this.faelle = []; this.jobs = []; this.bruch = new Map(); this.wank = new Map(); this.bild = 0; this.sperre = []; this.neu = []; this.frisch = []; this.rauch = []; this.spaet = []; this.an = true;
    for (let i = 0; i < 6; i++) this.leiber.push(new Leib(this, i)); const B = this.B = c.stage.buildings; this.W = c.stage.walls; this.vorrat = c.game?.still ? [] : [...new Set(c.world.blds.filter(b => b && planBurg(b.t)).map(b => b.t))]; /* hinter dem Hauptmenü stürzt nie etwas ein */ this.splitter = new Splitter(this);
    B.neigung = (b, r) => this.neigung(b, r); this.engines = B.engines; B.engines = (add, al) => this.engines.call(B, (k, x, y, z, yaw, o) => { const h = this.wank.size && c.world.bld(o.id), s = h && this.wank.get(h.tw); if (s) { _v.set(x, y, z).applyMatrix4(s.M4); add(k, _v.x, _v.y, _v.z, yaw, o); } else add(k, x, y, z, yaw, o); }, al); // Turmgeschütze stehen auf der geneigten Plattform
    const A = this.klang = c.stage.game?.audio; if (A?.play) { const p = this.spiel = A.play; A.play = (id, o) => (this.halte(id, o) ? undefined : p.call(A, id, o)); }
    if (this.rig = c.stage.rig) { const h = this.rigH = this.rig.heightAt; this.rig.heightAt = (x, z) => h(x, z) - this.unfertig(x, z); } // die Kamera steigt erst mit dem Schuttberg, sonst ruckt das Bild schon beim Knacken
  }
  get fx() { return this.c.stage.fx; }
  boden(x, z) { return this.c.heightAt(x, z) - schuttAt(this.c.world, x, z); } // Gelände ohne Schutt
  grund(x, z, t) { return this.c.heightAt(x, z) - schuttAt(this.c.world, x, z) * (1 - berg(t)); } // Boden samt dem Teil des Schuttbergs, der zur Zeit t schon liegt
  unfertig(x, z) { let k = 1; for (const F of this.faelle) if (hypot(x - F.cx, z - F.cz) < F.R + 4) k = min(k, berg(F.t)); return k < 1 ? schuttAt(this.c.world, x, z) * (1 - k) : 0; } // Schutt, den die Simulation schon kennt, der im Bild aber erst noch wächst
  leib() { let L = this.leiber.find(l => l.frei); if (!L) { if (this.leiber.length >= ZEILEN) return null; this.leiber.push(L = new Leib(this, this.leiber.length)); } L.frei = false; L.leeren(); this.tex.needsUpdate = true; return L; }
  gib(L) { L.kleid(this.leer); L.leeren(); L.frei = true; L.mesh.visible = false; }

  // ---------- Zerlegung: verteilt auf viele Bilder, je Modell nur einmal ----------
  hol(q, plan, vor) {
    let j = this.bruch.get(q.key); if (!j) { j = { key: q.key, g: zerlege(quelle(q.geo), plan), r: null, burg: !!plan.turm, n: 0 }; this.jobs.push(j); const H = [...this.bruch.values()].filter(k => !k.burg && k.r && !k.n); if (H.length > 10) { H[0].h?.dispose(); this.bruch.delete(H[0].key); } } // Häuser: nur die letzten zehn behalten
    this.bruch.delete(q.key); this.bruch.set(q.key, j); if (vor && !j.r) { const i = this.jobs.indexOf(j); if (i > 0) { this.jobs.splice(i, 1); this.jobs.unshift(j); } } return j;
  }
  arbeite(ms) { const t0 = performance.now(); while (this.jobs.length && performance.now() - t0 < ms) { const j = this.jobs[0], r = j.g.next(); if (r.done) { j.r = r.value; j.g = null; this.jobs.shift(); if (j.key) this.frisch.push(j); } } }
  // fertige Brocken gleich auf die Grafikkarte: ein Bild lang unsichtbar mitzeichnen, sonst fiele das Hochladen in den Augenblick des Einsturzes
  unter(x, z) { for (const F of this.faelle) if (F.t < F.T + 4 && hypot(x - F.cx, z - F.cz) < (F.weit ?? 2) + 2.5 + F.h * 0.4) return true; return false; }
  hoch() { const v = this.vor; if (v) { v.j.h = v.L.mesh.geometry; this.gib(v.L); this.vor = null; } if (this.frisch.length && !this.faelle.length && this.bild > 4) { const j = this.frisch.shift(), L = this.bruch.get(j.key) === j && !j.n ? this.leib() : null; if (L) { L.kleid(j.r.g); L.mesh.visible = true; this.vor = { j, L }; } } }

  // ---------- Ereignisse ----------
  event(e, w) {
    if (!this.an) return; switch (e.k) {
      case 'baufall': return e.da || this.bau(e, w);
      case 'mauerfall': return this.mauer(e, w);
      case 'fx':
        if (e.id === 'splash') return loeschwasser(this, e, w);
        if (e.id === 'build') {
          // Die kleine Flusssperre meldet beim Verlust Baustellenstaub.
          const id = w.flags?.h?.bruecke;
          if (!id || w.bld(id)) return;
          const r = this.B.rec.get(id);
          if (!r?.q.form?.f?.joche) return;
          const [x, , z] = r.W({ x: 0, y: 0, z: 0 });
          if (e.x !== x || e.z !== z) return;
        } else if (e.id !== 'collapse' || !this.verdeckt(e, w)) return;
        this.still = { t: w.t, x: e.x, z: e.z }; return true;
      case 'mauertreffer': if (e.st > e.alt) this.splitter.mauer(e, w); return;
      case 'ready': { const b = w.bld(e.b); if (b && planBurg(b.t) && !this.vorrat.includes(b.t)) this.vorrat.push(b.t); }
    }
  }
  // Der Sammeleffekt der Simulation kommt im selben Tick, bei Bauten sogar vor "baufall": unterdrücken, wo wir den Fall selbst zeigen
  verdeckt(e, w) {
    if (e.w === 1.4) return; // zerstörtes Gerät gehört anderen Bausteinen
    if (e.w === 3 && e.d === 3) this.stelle = { t: w.t, x: e.x, z: e.z }; for (const s of this.sperre) if (s.t === w.t && hypot(s.x - e.x, s.z - e.z) < 3) return true; for (const [id, r] of this.B.rec) if (!r.aufbau && !w.bld(id)) { const p = r.W({ x: 0, y: 0, z: 0 }); if (hypot(p[0] - e.x, p[2] - e.z) < 3) return true; } // Aufbauten wie Feuerkörbe melden keinen baufall und behalten ihren Effekt
    if (e.w === 3 && this.W?.seen) for (let z = -2; z < 3; z++) for (let x = -2; x < 3; x++) { const X = floor(e.x) + x, Z = floor(e.z) + z; if (w.inside(X, Z, 1) && this.W.seen[Z * w.N + X] & 3 && !w.wk[Z * w.N + X]) return true; } // Stollen: gleich danach meldet die Simulation die gefallenen Kacheln
  }
  // Der Einsturzton der Simulation kommt schon beim Ereignis. Bis kurz vor dem Aufschlag zurückhalten, damit Bild, Stoß und Ton zusammenfallen; beim Ereignis knirscht es nur
  halte(id, o) { const s = this.still; if (!s || !VOR[id] || s.t !== this.c.world.t || !o || hypot(s.x - o.x, s.z - o.z) > 0.6) return false; this.still = null; this.spaet.push({ id, o }); return true; }
  // Fallrichtung: zum Feind, sonst weg von der Hauptburg. Eckige Bauten kippen über eine Kante, Tore immer entlang der Durchfahrt, und niemand fällt in eine stehende Mauer, wenn daneben Platz ist
  richtung(F, dir, t) {
    const w = this.c.world, tor = !!BLD[t]?.gate; let x = dir?.[0] || 0, z = dir?.[1] || 0; if (hypot(x, z) < 0.1) { const k = w.blds.find(b => b.t === 'keep' && b.pl === F.pl), a = TAU * h2(F.id, 1, 511); x = k ? F.cx - k.cx : cos(a); z = k ? F.cz - k.cz : sin(a); if (hypot(x, z) < 1) { x = cos(a); z = sin(a); } }
    const a0 = atan2(x, z), kante = a => { if (t === 'towerRd') return a; const k = tor ? (cos(a - F.yaw) >= 0 ? F.yaw : F.yaw + PI) : round((a - F.yaw) / (PI / 2)) * PI / 2 + F.yaw; return a + atan2(sin(k - a), cos(k - a)) * (tor ? 1 : 0.75); }, zu = a => { let n = 0; for (const [d, g] of [[0.7, 1], [1.6, 0.8], [2.6, 0.5]]) for (const q of [-0.45, 0.45]) { const r = (F.weit ?? 2) + d, X = floor(F.cx + sin(a + q / r) * r), Z = floor(F.cz + cos(a + q / r) * r); if (!w.inside(X, Z, 1)) continue; const i = Z * w.N + X; if (w.wk[i] || (w.occ[i] && w.occ[i] !== F.id && w.bld(w.occ[i]))) n += g; } return n; };
    let best = 1e9, wi = a0; for (const d of [0, 0.5, -0.5, 1.05, -1.05, 1.57, -1.57, 2.1, -2.1, PI]) { const a = kante(a0 + d), k = abs(atan2(sin(a - a0), cos(a - a0))) * 1.1 + zu(a); if (k < best - 1e-3) { best = k; wi = a; } } F.ux = sin(wi); F.uz = cos(wi);
  }
  // Stil, Höhe und Zerlegungsplan eines Baus
  art(b, q) {
    const t = b.t, D = BLD[t], st = D.cost?.stone || 0, kalk = st > (D.cost?.wood || 0) * 1.6 || (t === 'keep' && steinern(this.c.world.pl[b.pl], b)), stein = st > 8 || kalk ? 1 : 0, burg = planBurg(b), stil = burg ? TURM : MASTEN.has(t) ? MAST : q.h > 1.1 ? HAUS : FLACH, h = hoch(b) || min(q.h * (stil === HAUS ? 0.92 : 1), stil === HAUS ? 6 : 9);
    return { stil, stein, h, holz: kalk ? 0 : 1, plan: burg || (stil === MAST ? planMast(q.h, t === 'lookout' ? 2 : t === 'gateWood' ? 3 : 0.6, hoch(b) || q.h, q.parts) : stil === HAUS ? planHaus(stein, q.parts, t === 'stairs') : null) };
  }
  bau(e, w) {
    const b = e.b, r = this.B.rec.get(b.id); if (!r) return;
    this.sperre.push({ t: w.t, x: b.cx, z: b.cz });
    const q = r.q;
    if (q.form?.f?.joche) {
      const L = this.leib();
      if (L) this.faelle.push(new Brueckenfall(this, L, b, r, teamRGB(w, b.pl)));
      return true;
    }
    const s = this.wank.get(b.id), { stil, stein, h, holz, plan } = this.art(b, q), nach = stil === TURM ? nachschlag(b) : 0;
    const o = { id: b.id, pl: b.pl, art: b.t, cx: b.cx, cz: b.cz, y: b.y, yaw: r.yaw, h: h * r.sy, sy: r.sy, w: b.w, d: b.d, R: min(b.w, b.d) * 0.42, breit: max(b.w, b.d) > 5, T: 0.3 + 0.48 * sqrt(h) + nach, nach, stil, plan, rund: b.t === 'towerRd', holz, brand: r.brand !== undefined && this.B.time - r.brand < 2, stein, weit: max(b.w, b.d) / 2, teile: q.parts?.length && stil !== TURM ? this.teile(b, r) : null }; this.richtung(o, e.dir, b.t);
    let F = s?.F; if (F) { // die Schieflage geht nahtlos in den Fall über
      const t0 = F.t; Object.assign(F, { t: 0, ruht: 0, stil, ux: o.ux, uz: o.uz, plan, T: o.T, nach, lx: s.vx, lz: s.vz }); F.achse.set(F.uz, 0, -F.ux); for (const z of F.Z) { z.a = (z.w.x - F.cx) * F.ux + (z.w.z - F.cz) * F.uz; if (z.f) z.f.t -= t0; else z.los = 99; } stil.uhr(F); stil.anfang(F); F.L.mesh.visible = true;
    } else {
      const L = this.leib(); if (!L) return true; F = new Fall(this, { ...o, L }); if (s) { F.lx = s.vx; F.lz = s.vz; } stil.uhr(F); L.farbe(teamRGB(w, b.pl), stil === TURM ? 0.75 : o.brand ? 0.9 : 0.4, r.rnd); if (plan) { F.job = this.hol(q, plan, true); F.job.n++; }
      if (F.job?.r) F.kleide(F.job.r); else { const g = q.geo; q.nullz ||= new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4), 4, true); L.kleid({ attributes: { ...g.attributes, zelle: q.nullz } }); } L.mesh.visible = true;
    } this.wank.delete(b.id);
    for (const [id, g] of this.B.rec) if (!w.bld(id) && id !== b.id) { const p = g.W({ x: 0, y: 0, z: 0 }), k = g.name.split(':')[0]; if (FUSS[k] && p[1] > b.y + 1 && abs(p[0] - b.cx) < b.w / 2 && abs(p[2] - b.cz) < b.d / 2) F.geraet = { k, w: V(p[0], p[1], p[2]), p: V(), q: new THREE.Quaternion(), yaw: g.yaw, team: teamRGB(w, b.pl) }; } // das Turmgeschütz fährt mit hinunter
    this.faelle.push(F); return true;
  }
  // wo die beweglichen Teile in diesem Augenblick stehen: die Gebäudedarstellung selbst rechnen lassen und die Lage abfangen
  teile(b, r) { const B = this.B, L = [], g = B.group; r.haut = [1, 1, 1, 1]; /* alle vier Dachseiten fallen mit, auch wenn gerade eine offen steht */ B.group = () => ({ putM: m => L.push(new THREE.Matrix4().fromArray(m)) }); try { r.q.parts.forEach((e, j) => { if (e.p.when !== 'gate') B.part(b, r, e, j, B.time, U.wind.value.z, U.time.value, null, 0); }); } finally { B.group = g; } return L; }
  // Mauerkachel: ihre Ecken liegen noch im Block der Mauerdarstellung, die erst in diesem Bild neu baut
  mauer(e, w) {
    const W = this.W, N = w.N, BS = 16, B = W?.blocks?.[floor(e.z / BS) * W.nb + floor(e.x / BS)], g = B?.mesh?.geometry, t = ((e.z % BS) * BS + e.x % BS) * 4, r = B?.r; if (!g || !r || !(r[t + 3] > r[t + 2])) return; this.sperre.push({ t: w.t, x: e.x + 0.5, z: e.z + 0.5 }); const L = this.leib(); if (!L) return true;
    const cx = e.x + 0.5, cz = e.z + 0.5, y = w.tileH(e.i), kan = d => (W.cls[e.i] >> (4 * d)) & 15, auf = d => kan(d) === 0 || kan(d) === 4, lx = auf(1) || auf(3) || !(auf(0) || auf(2)), q = kachel(g, r[t + 2], r[t + 3], cx, y, cz); // Kanten: 0 verbunden, 1 innen, 2 außen, 3 Bruch, 4 Turm
    const S = lx ? [0, 2] : [1, 3], dir = e.dir || [0, 0], wert = d => (kan(d) === 2 ? 1 : kan(d) === 1 ? -1 : 0) + 0.6 * (DX[d] * dir[0] + DZ[d] * dir[1]), vorn = wert(S[0]) >= wert(S[1]) ? S[0] : S[1], hinten = S[0] === vorn ? S[1] : S[0], frei = d => { const X = e.x + DX[d], Z = e.z + DZ[d]; return w.inside(X, Z, 1) && !w.wk[Z * N + X] && !w.occ[Z * N + X]; };
    const holz = e.wk === 1 ? 1 : 0, plan = holz ? planPalisade() : planMauer({ h: e.h, w: [0, 1, 2, 3].map(d => (auf(d) ? 0.5 : 0.385)), lx: lx ? 1 : 0, aus: lx ? DZ[vorn] : DX[vorn], x: e.x, z: e.z, grund: schraeg(W.dia?.[e.i]) }), F = new Fall(this, { id: e.i, pl: e.pl, art: 'mauer', cx, cz, y, h: e.h, w: 1, d: 1, R: 0.5, T: 0.3 + 0.48 * sqrt(e.h), stil: holz ? PALISADE : MAUER, plan, nx: DX[vorn], nz: DZ[vorn], ux: DX[vorn], uz: DZ[vorn], aussen: frei(vorn), innen: frei(hinten), holz, L, eigen: true });
    F.stil.uhr(F); L.farbe([1, 1, 1], 0, 0.5); L.kleid(ganz(q), true); F.job = { g: zerlege(q, plan), r: null }; this.jobs.unshift(F.job); L.mesh.visible = true; this.faelle.push(F); this.neu.push(F); return true;
  }
  // Kacheln, die im selben Augenblick fallen: von der Trefferstelle weg versetzt, ein gemeinsamer Stoß
  staffeln() { const L = this.neu, s = this.stelle?.t >= this.c.world.t - 1 ? this.stelle : { x: L[0].cx, z: L[0].cz }; for (const F of L) { F.t = -min(1.3, 0.21 * hypot(F.cx - s.x, F.cz - s.z) + 0.05 * h2(F.id, 3, 27)); /* der Riss läuft sichtbar durch die Mauer, Stück für Stück gibt nach */ F.zahl = L.length; } const M = L.slice().sort((a, b) => b.t - a.t); M[0].erster = 1; M[(M.length - 1) >> 1].haupt = 1; L.length = 0; }

  // ---------- Bild ----------
  update(dt) {
    const w = this.c.world, n = ++this.bild; if (n < 4) { for (const L of this.leiber) L.mesh.visible = true; } else if (n === 4) for (const L of this.leiber) if (L.frei || L === this.splitter.L) L.mesh.visible = false; // in den ersten Bildern sichtbar, damit der Shader vorab übersetzt wird
    if (w.ev.length) for (const e of w.ev) if (e.k === 'baufall' && !e.da) e.da = this.bau(e, w); // gefallen, aber noch nicht gemeldet (Bild zwischen Takt und Verteilung): sonst fehlte der Bau ein Bild lang
    if (this.neu.length) this.staffeln(); if (this.sperre.length) this.sperre = this.sperre.filter(s => w.t - s.t < 3);
    if (n > 30 && this.vorrat.length && !this.jobs.length) { const t = this.vorrat.pop(), b = w.blds.find(b => b.t === t), r = b && this.B.record(b); if (r) this.hol(r.q, planBurg(b)); } if (this.jobs.length) this.arbeite(this.faelle.some(f => !f.B && f.job) ? 4.2 : 1.5);
    this.hoch(); let an = false; for (let i = this.faelle.length - 1; i >= 0; i--) { const F = this.faelle[i]; F.t += dt; this.fall(F, dt); an = true; if (F.ende) { if (F.job?.n) { F.job.n--; F.job.h = F.L.mesh.geometry; } this.gib(F.L); this.faelle.splice(i, 1); if (!(F instanceof Brueckenfall)) this.rauch.push(F); } }
    for (let i = this.spaet.length - 1; i >= 0; i--) { const { id, o } = this.spaet[i], F = this.faelle.find(f => hypot(f.cx - o.x, f.cz - o.z) < 2.2); if (!F || F.t > F.T - VOR[id]) { this.spaet.splice(i, 1); this.spiel.call(this.klang, id, o); } }
    for (let i = this.rauch.length - 1; i >= 0; i--) { const F = this.rauch[i]; F.t += dt; F.stil.ablauf(F, F.t, dt); if (F.t > F.T + 3.2) this.rauch.splice(i, 1); } // die Brocken sind weg, aus dem Schutt steigt noch Staub
    if (this.wank.size && this.schief(dt)) an = true; if (this.splitter.update(dt)) an = true; if (an) this.tex.needsUpdate = true;
  }
  fall(F, dt) {
    if (F instanceof Brueckenfall) return F.bild();
    ART_ = gestein(this.c.world, F.pl);
    const L = F.L; if (!F.B && F.job?.r) F.kleide(F.job.r); if (!F.B && F.job && F.t > 0.16) F.t = 0.1 + 0.06 * rnd(); const t = F.t; // noch in Arbeit: der Bau zittert so lange, statt später zu springen
    if (!F.B) { const z = F.eins ||= { w: V(F.cx, F.y, F.cz), p: V(), q: new THREE.Quaternion(), s: V(1, 1, 1) }; if (F.stil === TURM) TURM.block(F, z.w, t, z.p, z.q); else F.stil.gruppe(F, z, t); L.setz(0, [0, 0, 0], z.p, z.q, z.s, F.c0, F.s0); }
    else for (const z of F.Z) { if (!z.f && t >= z.los) F.stil.loesen(F, z, min(t, z.los + 0.05)); F.lage(z, t); if (z.s.x === 0) L.weg(z.i); else L.setz(z.i, z.z.c, z.p, z.q, z.s, F.c0, F.s0); }
    if (F.B && t > 0.3 && t < F.T + 0.3 && dt) for (F.f = (F.f || 0) + dt * 5 * min(40, F.Z.length) * this.fx.density; F.f > 1; F.f--) { const z = F.Z[(rnd() * F.Z.length) | 0]; if (z.f && !z.unten && z.z.gr > 0.45) wolke(this.fx, z.p.x + rs(z.z.gr * 0.3), z.p.y + rs(z.z.gr * 0.3), z.p.z + rs(z.z.gr * 0.3), z.f.v.x * 0.5 + rs(0.4), -2.2, z.f.v.z * 0.5 + rs(0.4), rr(0.35, 0.75), 0.14 + 0.07 * z.z.gr, rr(0.35, 0.6), 0.32, F.holz, -1.4); } // Kalkfahnen hinter den fallenden Brocken
    for (const z of F.landet) aufschlag(F, z); F.landet.length = 0; if (F.klapp) { for (const [z, f] of F.klapp) aufschlag(F, z, f); F.klapp = null; } F.stil.ablauf(F, t, dt); if (t > F.weg) F.ende = true;
  }
  // Turmgeschütz auf der kippenden Plattform; beim Zerfall zerschellt es zu Balken
  figuren(add, o, S) {
    if (S) for (const F of this.faelle) { const g = F.geraet; if (!g || F.stil !== TURM) continue; if (F.t <= F.t2 + 0.1) { TURM.block(F, g.w, max(0, F.t), g.p, g.q); S.add(g.k, g.p.x, g.p.y + FUSS[g.k] * (1 - weich(0, 0.12, F.t)), g.p.z, g.yaw, { phase: 0, team: g.team, seed: 0.4, id: F.id }); continue; }
      F.geraet = null; const f = this.fx; for (let i = 0; i < 7; i++) f.debris('beam', g.p.x + rs(0.5), g.p.y + 0.3, g.p.z + rs(0.5), F.ux * 2.4 + rs(1.4), rr(-1.5, 0.8), F.uz * 2.4 + rs(1.4), [rr(0.5, 1.1), 1, 1], FX.pick(FX.WOODS), rr(2.5, 4)); FX.bits(f, FX.T.chip, g.p.x, g.p.y + 0.4, g.p.z, 10, 3, 0.09, FX.WOODS); }
  }

  // ==================== 7. Schieflage ====================
  // Unter 35 % Mauerwerk übernimmt der Baustein den Turm: geneigt, mit offenen Fugen und fehlenden Zinnen. Tore behalten ihre beweglichen Teile, nur der Baukörper kommt von hier
  neigung(b, r) {
    if (b.t === 'mb_pfaehle' && this.an && this.faelle.some(f => f instanceof Brueckenfall && f.verdeckt(b))) return false;
    if (b.t === 'mb_bruecke' || b.t === 'pr_bruecke') return null; // keine Hauszerlegung für die Fahrbahn
    if (!this.an) return null; if (b.att) r.aufbau = 1; else if (!r.vorb && (b.hp < b.mhp * 0.6 || b.burn > 0.2)) { r.vorb = 1; const p = this.art(b, r.q).plan; if (p) this.hol(r.q, p); } // angeschlagen: die Zerlegung schon einmal vorbereiten
    const s = this.wank.get(b.id) || (b.hp < b.mhp * SCHIEF && planBurg(b.t) ? this.wankt(b, r) : null);
    if (b.gate || BLD[b.t]?.tower) r.lastSiegeFrame = this.bild;
    if (!s) { if (!b.att || !this.wank.size) return null; const h = this.wank.get(b.tw || this.c.world.occ[this.c.world.idx(b.cx, b.cz)]); return h ? (r.nm ||= new THREE.Matrix4()).makeRotationY(r.yaw).setPosition(b.cx, b.y, b.cz).premultiply(h.M4) : null; } // Aufbauten neigen sich mit
    s.n = this.bild; if (s.F) return b.gate ? NULLM : false; return (s.M ||= new THREE.Matrix4()).makeRotationY(r.yaw).setPosition(b.cx, b.y, b.cz).premultiply(s.M4);
  }
  wankt(b, r) { const s = { id: b.id, b, r, th: 0, von: 0, ziel: 0, seit: 9, vx: 0, vz: 0, hp: b.hp, n: -1, M4: new THREE.Matrix4(), Q4: new THREE.Quaternion(), neu: 1, a: 0 }, o = { id: b.id, pl: b.pl, cx: b.cx, cz: b.cz, yaw: r.yaw, weit: b.w / 2 }; this.richtung(o, fallrichtung(this.c.world, b.cx, b.cz, b.pl), b.t); s.ux = o.ux; s.uz = o.uz; this.wank.set(b.id, s); this.stufen(s, this.bild < 12 || r.lastSiegeFrame !== this.bild - 1); return s; }
  // neuer Zielwinkel nach einem Treffer. sofort: beim Laden steht der Turm schon schief
  stufen(s, sofort) { ART_ = gestein(this.c.world, s.b.pl); const b = s.b, f = b.hp / b.mhp, voll = b.mnt || this.c.world.near(b.cx, b.cz, b.w * 0.5).some(u => u.up), mx = b.gate ? 1.5 : voll ? min(1.8, 0.19 / hoch(b) / DEG) : 2.5, k = s.frac = kl((SCHIEF - f) / (SCHIEF - 0.04)); s.von = s.th; s.ziel = f < SCHIEF ? (0.8 + (mx - 0.8) * k) * DEG : 0; s.rissz = f < SCHIEF ? 0.12 + 0.5 * k : 0; s.seit = sofort ? 9 : 0; if (sofort) s.th = s.ziel; }
  schief(dt) {
    let an = false; const w = this.c.world; for (const [id, s] of this.wank) {
      const b = s.b; if (b.gone || w.bld(id) !== b || (b.hp >= b.mhp * SCHIEF && s.th < 1e-4)) { if (s.job) s.job.n--; if (s.F) { s.job.h = s.F.L.mesh.geometry; this.gib(s.F.L); } this.wank.delete(id); continue; }
      const seh = s.n === this.bild - 1; if (b.hp < s.hp - b.mhp * 0.002) { // Treffer: ein Schub zur Schadensseite, Zittern, Steine brechen heraus
        const d = (s.hp - b.hp) / b.mhp, q = fallrichtung(w, b.cx, b.cz, b.pl); if (hypot(q[0], q[1]) > 0.1) { const o = { id, pl: b.pl, cx: b.cx, cz: b.cz, yaw: s.r.yaw, weit: b.w / 2 }; this.richtung(o, q, b.t); const x = s.ux + o.ux * 0.5, z = s.uz + o.uz * 0.5, l = hypot(x, z) || 1; s.ux = x / l; s.uz = z / l; } this.stufen(s); if (seh && d > 0.006) this.splitter.turm(s, d); s.los = 1;
      } else if (b.hp > s.hp + b.mhp * 0.01) { this.stufen(s); s.los = 1; } s.hp = b.hp;
      if (!s.job) { s.job = this.hol(s.r.q, planBurg(b)); s.job.n++; } if (!s.F && s.job.r) { const L = this.leib(); if (L) { const F = s.F = new Fall(this, { id, pl: b.pl, art: b.t, cx: b.cx, cz: b.cz, y: b.y, yaw: s.r.yaw, h: hoch(b), w: b.w, d: b.d, R: min(b.w, b.d) * 0.42, breit: max(b.w, b.d) > 5, T: 9, plan: planBurg(b), rund: b.t === 'towerRd', holz: 0, ux: s.ux, uz: s.uz, stil: STEHT, ruht: 1, L, job: s.job, M4: s.M4, Q4: s.Q4, weg: 1e9 }); L.farbe(teamRGB(w, b.pl), 0, s.r.rnd); F.kleide(s.job.r); F.kronen = F.Z.filter(z => z.z.zinne).sort((a, c) => (c.a - a.a) * 0.3 + (c.k - a.k) * 2); F.flanke = F.Z.filter(z => z.z.art === ART.BLOCK && z.z.c[1] > 0.32 * hoch(b) && z.z.c[1] + z.z.h[1] < 0.93 * hoch(b) && z.a > 0.2 * F.R && (!b.gate || z.r > 1.4)).sort((a, c) => c.a + c.k * 0.5 - a.a - a.k * 0.5); s.neu = 1; this.luecken(s, s.seit > 1.2); } }
      s.seit += dt; const F = s.F, zit = s.seit < 0.55 ? 0.4 * DEG * exp(-5 * s.seit) * sin(TAU * 9 * s.seit) : 0, th = s.von + (s.ziel - s.von) * weich(0, 0.8, s.seit); if (abs(th - s.th) > 1e-6 || zit || s.neu || (F && abs(F.riss - s.rissz) > 1e-4)) {
        s.th = th; s.neu = zit ? 1 : 0; const x = s.uz * (th + zit), z = -s.ux * (th + zit * 0.6), a = hypot(x, z); s.vx = s.uz * th; s.vz = -s.ux * th; if (a > 1e-7) s.Q4.setFromAxisAngle(_w.set(x / a, 0, z / a), a); else s.Q4.identity(); _v.set(b.cx, b.y, b.cz); s.M4.makeRotationFromQuaternion(s.Q4); _p0.copy(_v).applyMatrix4(s.M4); s.M4.setPosition(_v.x - _p0.x, _v.y - _p0.y - 0.19 * b.w * sin(th), _v.z - _p0.z); // Drehpunkt in der Mitte des Fußes, ein wenig eingesunken: Oben wandert die Plattform weniger als eine Brüstung breit
        if (F) { F.riss += (s.rissz - F.riss) * min(1, s.seit > 5 ? 1 : dt * 5); if (abs(F.riss - s.rissz) < 0.002) F.riss = s.rissz; F.neu = 1; }
      }
      if (F) {
        F.t += dt; F.L.mesh.visible = seh; if (s.los) { s.los = 0; this.luecken(s); } let bew = false; for (const z of F.Z) if (z.f ? F.t < z.f.t + z.f.d + 1.2 : F.t >= z.los) bew = true; // was unten liegt, bleibt liegen, bis der Turm fällt oder ausgebessert ist
        if (F.neu || bew) { F.neu = 0; an = true; for (const z of F.Z) { if (!z.f && F.t >= z.los) STEHT.loesen(F, z, F.t); F.lage(z, F.t); if (z.s.x === 0) F.L.weg(z.i); else F.L.setz(z.i, z.z.c, z.p, z.q, z.s, F.c0, F.s0); } for (const z of F.landet) aufschlag(F, z); F.landet.length = 0; }
        const dmg = b.hp < b.mhp * 0.93 ? min(1, (1 - b.hp / b.mhp) * 1.15) : 0; if (abs(dmg - (F.dmg ?? -1)) > 0.01) { F.dmg = dmg; F.L.farbe(teamRGB(w, b.pl), dmg, s.r.rnd); }
      } if (seh && dt) this.rieseln(s, dt);
    } return an;
  }
  // je weiter der Turm herunter ist, desto mehr fehlt ihm: Zinnen zuerst auf der Schadensseite, ab der Hälfte des Wegs bricht ein Brocken aus der Flanke. Nach dem Ausbessern steht alles wieder
  luecken(s, sofort) {
    const F = s.F, f = s.frac, setz = (L, n) => L.forEach((z, i) => { if (i < n && !z.f && z.los > 98) { if (sofort) STEHT.loesen(F, z, F.t, 1); else z.los = F.t + (L === F.flanke ? 0 : 0.25 * z.k); F.neu = 1; } else if (i >= n && (z.f || z.los < 99)) { if (z.f) FX.puffs(this.fx, z.f.x1, z.f.y1, z.f.z1, 5, 0.9, 1, ART_?.KALK || KALK, 0.4, 0.9); z.f = null; z.unten = 0; z.los = 99; F.neu = 1; } }); setz(F.kronen, round(F.kronen.length * 0.5 * f ** 0.8)); setz(F.flanke, f > 0.88 ? 2 : f > 0.42 ? 1 : 0);
  }
  // Kalk rieselt aus den Fugen, nach Treffern stärker
  rieseln(s, dt) { ART_ = gestein(this.c.world, s.b.pl); const b = s.b, f = this.fx, h = hoch(b); for (s.a += dt * (s.seit < 0.7 ? 14 : 0.8 + 1.4 * s.frac) * f.density; s.a > 1; s.a--) { const a = atan2(s.ux, s.uz) + rs(1.9), q = (min(b.w, b.d) * 0.42 + 0.03) * (b.t === 'towerRd' ? 1 : 1 / max(abs(sin(a)), abs(cos(a)))), x = b.cx + sin(a) * q, z = b.cz + cos(a) * q, y = b.y + h * rr(0.25, 0.92); wolke(f, x, y, z, sin(a) * rr(0.1, 0.5), rr(-0.6, -0.1), cos(a) * rr(0.1, 0.5), rr(0.7, 1.3), 0.04, rr(0.12, 0.26), 0.42, 0, -1.1); if (rnd() < 0.3) { const g = f.p(FX.T.shard, x, y, z, sin(a) * 0.4, 0, cos(a) * 0.4, 1.3, 0.035, 0.03, FX.pick(FX.ROCKS), 1); f.F[g + FX.SPIN] = rs(10); } } }
  sicht(an) { this.an = an; if (!an) { for (const s of this.wank.values()) { if (s.job) s.job.n--; if (s.F) this.gib(s.F.L); } this.wank.clear(); } }
  dispose() { this.B.neigung = null; this.B.engines = this.engines; if (this.spiel) this.klang.play = this.spiel; if (this.rig) this.rig.heightAt = this.rigH; for (const L of this.leiber) { L.mesh.removeFromParent(); L.mesh.geometry.dispose(); } for (const j of this.bruch.values()) j.h?.dispose(); this.mat.dispose(); this.tex.dispose(); this.faelle.length = 0; this.wank.clear(); }
}
