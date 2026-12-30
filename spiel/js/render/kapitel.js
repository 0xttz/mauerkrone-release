// Was sich in den Preußen-Kapiteln auf dem Wasser bewegt: Schiffe aus Elbing und der Ausfall der Hungernden (w.flags.h, js/sim/preussen-hunger.js). Nur Ansicht.
import { FieldLitters } from './field-litter.js';
import { teamRGB } from './buildings.js';
import { makeLitter, carryLitter } from './gate-litter.js';
import * as THREE from 'three/webgpu';
import { ORTE3, BAU, HOEFE, nogat3, DAMM, dammlinie } from '../data/preussen/karten-kap3.js';
import { dammhoch } from '../sim/preussen-ton.js';
import { heute, ausZahl } from '../sim/preussen-kalender.js';
import { WATER_Y, landOf } from './terrain.js';
import { rippleTex } from './groundtex.js';
import { Fn, If, attribute, texture, property, uniform, positionWorld, cameraPosition, cameraViewMatrix, float, vec2, vec3, vec4, mix, smoothstep, max, dot, exp, pow, sin, normalize, reflect, transformNormalByViewMatrix } from 'three/tsl';
import { U, noiseTex, skyColor, shadowWithClouds } from './atmos.js';
import { snowMask } from './material.js';
import { TOR2, GLOCKE } from '../data/preussen/karten-kap2.js';
import { pregel, ANLEGER, BRUECKE, BURG, STADT, DOERFER, WALD, TORE } from '../data/preussen/karten-kap1.js';
const kiste = (g, w, h, d, x, y, z, c, rx = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.9 })); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
// Rumpf aus Planken: Spanten entlang der Länge, je Seite ein paar Gänge, die übereinander greifen wie bei einer Kogge
const BORD = 0.36, ACHTERN = 1.16;
function rumpf(g, { l, b, h, sprung, gaenge, n = 14, farben, deck }) {
  const breit = t => b * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 0.55), hoch = t => sprung * t * t * t * t, P = [], C = [], c = new THREE.Color(), F = farben.map(f => new THREE.Color(f)), viereck = (a, q, r, s, f, hell) => { c.copy(f).multiplyScalar(hell); for (const v of [a, q, r, a, r, s]) { P.push(...v); C.push(c.r, c.g, c.b); } };
  const punkt = (t, k, aus) => { const f = k / gaenge, w = breit(t) * (0.42 + 0.58 * Math.sin(f * Math.PI / 2)) + aus; return [t * l * (0.9 + 0.1 * f), hoch(t) * f + h * f - 0.12, w]; };
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const t0 = i / n * 2 - 1, t1 = (i + 1) / n * 2 - 1; for (let k = 0; k < gaenge; k++) { const m = v => [v[0], v[1], v[2] * s], A = m(punkt(t0, k ? k - 0.25 : 0, 0.05)), B = m(punkt(t1, k ? k - 0.25 : 0, 0.05)), D = m(punkt(t1, k + 1, 0)), E = m(punkt(t0, k + 1, 0)), f = F[(k + (i >> 2)) % F.length], hell = 0.92 + 0.16 * ((i * 7 + k * 3) % 5) / 5; viereck(A, B, D, E, f, hell); viereck(E, D, B, A, f, hell * 0.7); } const R0 = punkt(t0, gaenge, 0), R1 = punkt(t1, gaenge, 0), q = (v, d, y) => [v[0], v[1] + y, (v[2] + d) * s]; viereck(q(R0, -0.07, 0.04), q(R1, -0.07, 0.04), q(R1, 0.07, 0.04), q(R0, 0.07, 0.04), F[0], 1.15); viereck(q(R0, 0.07, 0.04), q(R1, 0.07, 0.04), q(R1, -0.07, 0.04), q(R0, -0.07, 0.04), F[0], 1.15); }
  for (let i = 0; i < n; i++) { const t0 = i / n * 2 - 1, t1 = (i + 1) / n * 2 - 1, A = punkt(t0, 1, 0), B = punkt(t1, 1, 0); viereck([A[0], A[1], -A[2]], [A[0], A[1], A[2]], [B[0], B[1], B[2]], [B[0], B[1], -B[2]], F[F.length - 1], i % 2 ? 0.8 : 0.9); }
  // Bohlen zwischen Achterkastell und Vorschiff im Netz des Rumpfs. Das
  // leichte Deck der Ausfallenden trägt die Besatzung über dem Kielraum.
  if (deck) for (let i = 0; i < 14; i++) {
    const x = -1.6 + 0.3 * i, X = x + 0.29, z = breit(x / 3.3) * 0.81, Z = breit(X / 3.3) * 0.81;
    viereck([x, BORD, -z], [x, BORD, z], [X, BORD, Z], [X, BORD, -Z], i % 3 ? F[0] : F[2], 0.93);
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.computeVertexNormals(); const m = new THREE.Mesh(G, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; g.add(m); return m;
}
function segel(g, farbe, kreuz) { // gebläht, mit Bahnen
  const n = 16, P = [], C = [], N = [], c = new THREE.Color(), tuch = new THREE.Color(farbe), schwarz = new THREE.Color('#1d1a19'), v = (a, q) => [0.35 + 0.75 * Math.sin(a * Math.PI) * Math.sin(Math.min(1, q * 1.15) * Math.PI * 0.8), 2.0 + 2.7 * q, (a - 0.5) * (3.7 - 0.3 * (1 - q))];
  const senk = (a, q) => { const e = 0.01, A = v(a + e, q), B = v(a - e, q), D = v(a, q + e), E = v(a, q - e), u = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], w = [D[0] - E[0], D[1] - E[1], D[2] - E[2]], k = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...k) || 1; return k.map(x => x / l); }; // weiche Wölbung statt sichtbarer Dreiecke
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const a = i / n, q = k / n, d = 1 / n, x = Math.abs(a + d / 2 - 0.5), y = Math.abs(q + d / 2 - 0.5), im = kreuz && ((x < 0.09 && y < 0.375) || (y < 0.09 && x < 0.375)); c.copy(im ? schwarz : tuch).multiplyScalar(im ? 1 : (i >> 1) % 2 ? 1 : 0.94); for (const p of [[a, q], [a + d, q], [a + d, q + d], [a, q], [a + d, q + d], [a, q + d]]) { P.push(...v(...p)); N.push(...senk(...p)); C.push(c.r, c.g, c.b); } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const m = new THREE.Mesh(G, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); m.castShadow = true; g.add(m); return m;
}
function schiff(rahe) {
  const g = new THREE.Group(); rumpf(g, { l: 3.5, b: 1.15, h: 0.95, sprung: 0.6, gaenge: 5, deck: rahe, farben: ['#8f6d47', '#7d5c3a', '#86653f', '#5a432c'] });
  kiste(g, 1.3, 0.12, 1.7, -2.3, 1.1, 0, '#8f6d47'); for (const z of [-0.82, 0.82]) kiste(g, 1.3, 0.34, 0.08, -2.3, 1.32, z, '#7d5c3a'); kiste(g, 0.08, 0.34, 1.7, -2.95, 1.32, 0, '#7d5c3a'); // Achterkastell
  if (!rahe) for (const [x, y, z, c] of [[-0.6, 0.45, 0.3, '#b59a6a'], [-0.9, 0.45, -0.35, '#a98a5e'], [1.1, 0.45, 0.1, '#6b4e31'], [1.5, 0.42, -0.3, '#b59a6a']]) kiste(g, 0.55, 0.5, 0.5, x, y, z, c); // Säcke und Fässer
  kiste(g, 0.15, 5.1, 0.15, 0.15, 2.55, 0, '#4a3625');
  const tuch = segel(g, rahe ? '#cbbf9f' : '#e6dcc2', !rahe);
  kiste(g, 0.13, 0.13, 3.9, 0.3, 4.75, 0, '#4a3625');
  if (rahe) {
    g.tuch = tuch;
    for (const m of g.children) {
      m.material.transparent = true;
      m.material.forceSinglePass = true;
    }
  }
  return g;
}
function boot() { const g = new THREE.Group(); rumpf(g, { l: 1.7, b: 0.52, h: 0.42, sprung: 0.3, gaenge: 3, n: 10, farben: ['#91806a', '#7a6a55', '#4a3625'] }); for (const x of [-0.75, 0.05, 0.85]) kiste(g, 0.18, 0.05, 0.84, x, 0.2, 0, '#a98a5e'); for (const z of [-0.2, 0.22]) kiste(g, 1.9, 0.05, 0.05, 0.1, 0.27, z, '#b59a6a', 0, 0.02); return g; }
// Leute, von denen der Text spricht: Vertriebene vor dem Nordtor, die Bäcker aus der Stadt, die Familien aus Kalgen. Sie stehen und gehen nur hier, die Simulation zählt sie als Mäuler.
const ZUG = { hinaus: { n: 40, x: 111, z: BURG.z0 - 11, b: 8, t: 3, wege: { durch: [[115, 62], [113, 34], [112, 12]], zurück: [[112, 90]] }, warte: { zurück: 190 } }, stadt: { n: 60, x: STADT.x + 2, z: STADT.z + 15, b: 11, t: 1.7, wege: { frei: [[47, 87], [40, 81], [9, 84]], getrieben: [[80, 96], TORE.w] }, warte: {} } };
const LIEGT = ['fallB', 'fallVL', 'fallVR'], zufall = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }, GANG = 0.105, WER = i => (i % 7 === 3 ? 'child' : i % 2 ? 'peasantF' : 'peasant');
// Der erste Ausfall kommt westwärts. Die Boote teilen sich an den beiden
// Ufern und holen vor dem Anlegen die Segel zur Rah hinauf.
const sanft = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
function reffen(q, r) {
  q.tuch.scale.set(1 - 0.87 * r, 1 - 0.94 * r, 1);
  q.tuch.position.set(0.35 * (1 - q.tuch.scale.x), 4.7 * (1 - q.tuch.scale.y), 0);
}
function anlegen(q, i, X, T) {
  const u = q.userData, seite = i === 1 ? 1 : -1;
  if (u.fade) {
    u.fade = 0;
    for (const m of q.children) m.material.opacity = 1;
  }
  u.fahrt = T;
  const kurs = u.kurs = sanft((BRUECKE.x + 19 - (X - 6 * i)) / 14.5);
  const x = X + 2.1 * kurs;
  q.position.set(x, WATER_Y - 0.045 + 0.045 * Math.sin(T * 0.17 + i), pregel(x) + seite * (2 + 3 * kurs));
  q.rotation.set(0.028 * Math.sin(T * 0.13 + i), Math.PI + seite * 0.7 * kurs, 0);
  reffen(q, sanft((kurs - 0.32) / 0.66));
}

// Am Landungstakt übernimmt die echte Welle. Keine zweite Kampftruppe
// an Bord. Nur der Schiffer bleibt beim auslaufenden Boot. Nach dem Laden
// einer bereits erfolgten Landung werden die Schiffe nicht neu aufgestellt.
function auslaufen(q, T) {
  const u = q.userData, t = T - u.fahrt;
  if (!(t >= 0 && t < 19)) return false;
  u.fade = sanft((t - 5) / 14);
  for (const m of q.children) m.material.opacity = 1 - u.fade;
  reffen(q, 1);
  return true;
}

const platz = new THREE.Vector3();
function besatzung(q, i, w, T, add, an) {
  const u = q.userData, seite = i === 1 ? 1 : -1;
  const mann = (j, art, x, z, blick) => {
    const seed = zufall(3 * i + j, 17), wach = j && u.kurs > 0.34;
    platz.set(x, j ? BORD : ACHTERN, z).applyQuaternion(q.quaternion).add(q.position);
    add(art, platz.x, platz.y, platz.z, q.rotation.y + Math.PI / 2 + blick,
      wach ? an.guard : an.idle, T / 10 + seed * 3, {
        id: 7000400 + i * 3 + j, seed, frei: true, fade: u.fade || 0,
        team: teamRGB(w, 1), tracht: j ? w.pl[1]?.partei : undefined,
      });
  };
  mann(0, 'fisher', -2.35, -seite * 0.24, seite * (0.18 + u.kurs * 0.38));
  if (w.flags.h.los?.ph !== 0) return;
  mann(1, i === 1 ? 'swordsman' : 'spearman', 1.96, -seite * 0.16, seite * 0.24);
  mann(2, i === 1 ? 'spearman' : 'swordsman', -0.87, seite * 0.23, -seite * (0.58 - 0.32 * u.kurs));
}

function unterwegs(P, s) { let i = 1; for (; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s <= l) { const f = s / (l || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f, Math.atan2(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])]; } s -= l; } return null; }
function pfaehle() { const g = new THREE.Group(); for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) kiste(g, 0.14, 1.5, 0.14, x, 0.55, z, '#a98a5e', 0, x * 0.04); for (const s of [-1.1, 1.1]) { kiste(g, 2.2, 0.05, 0.05, 0, 1.0, s, '#d8c79a'); kiste(g, 0.05, 0.05, 2.2, s, 1.0, 0, '#d8c79a'); } kiste(g, 0.06, 0.5, 0.7, -1.1, 1.45, -0.75, '#4f86a8'); return g; }
// Kapitel 2: der Brotkorb vor dem Tor und der große Kessel an seiner Stange
function drehkoerper(g, P, farbe, rauh = 0.9, seg = 14) { const m = new THREE.Mesh(new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), seg), new THREE.MeshStandardNodeMaterial({ color: farbe, roughness: rauh, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
function brotkorb() {
  const { sin, cos, PI, abs, max, min } = Math, tau = 2 * PI;
  const positions = [], colors = [], indices = [], c = new THREE.Color();
  const noise = (x, y) => { const n = sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  function point(x, y, z, shade = 1) {
    positions.push(x, y, z);
    colors.push(c.r * shade, c.g * shade, c.b * shade);
  }
  // Wrap the first axis so the highlights continue across the seam.
  function surface(n, rows, sample) {
    const start = positions.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < n; i++) {
      sample(tau * i / n, j / rows, i, j);
      if (j === rows) continue;
      const a = start + j * n + i, b = start + j * n + (i + 1) % n;
      indices.push(a, a + n, b, b, a + n, b + n);
    }
  }

  const radius = y => 0.284 + y * (0.6 - 0.64 * y);
  // A dark lining behind the reeds supports the bottom layer of bread.
  surface(48, 4, (a, t) => {
    const y = [0, 0, 0.15, 0.266, 0.266][4 * t], r = t === 0 || t === 1 ? 0 : radius(y) - 0.012;
    c.set('#533318');
    point(cos(a) * r, y, sin(a) * r, 1);
  });
  for (let k = 0; k < 28; k++) {
    const angle = k * tau / 28;
    surface(6, 8, (a, t) => {
      const y = 0.355 * t, r = radius(y);
      c.set('#a46a37');
      point(r * cos(angle) + 0.012 * cos(a), y, r * sin(angle) + 0.012 * sin(a), 0.68 + t * 0.4);
    });
  }
  // Alternating osiers pass in front of and behind each upright.
  for (let k = 0; k < 11; k++) {
    surface(112, 6, (a, t, i) => {
      const wave = cos(14 * a + k * PI), y = 0.019 + k * 0.031 + 0.017 * sin(t * tau) + 0.003 * sin(a * 5 + k);
      const r = radius(y) + 0.014 * wave + 0.009 * cos(t * tau);
      c.set(['#b98049', '#a16a38', '#c18e57', '#ae773e'][k % 4]);
      point(r * cos(a), y, r * sin(a), (0.65 + y + 0.14 * wave) * (0.86 + 0.28 * noise(i, k)));
    });
  }
  for (const phase of [0, PI]) {
    surface(168, 6, (a, t) => {
      const twist = 21 * a + phase, r = 0.415 + 0.012 * cos(twist) + 0.014 * cos(tau * t);
      c.set(phase ? '#b27841' : '#cc9a5d');
      point(r * cos(a), 0.356 + 0.012 * sin(twist) + 0.014 * sin(tau * t), r * sin(a));
    });
  }

  // Flat soles on the lining, then a smaller crown loaf across the inner shoulders.
  const flour = new THREE.Color('#efd9af'), crumb = new THREE.Color('#df9851');
  for (let k = 0; k < 5; k++) {
    const upper = k === 4, angle = k * PI / 2 + 0.35, d = upper ? 0 : 0.194;
    const yaw = upper ? -0.56 : angle + 0.08 * sin(k * 4);
    const length = upper ? 0.184 : 0.17 + 0.009 * sin(k * 7), width = 0.131 + 0.009 * cos(k * 4);
    const base = upper ? 0.399 : 0.264, height = 0.179 + 0.012 * sin(k * 5);
    surface(48, 22, (a, t, i, j) => {
      const v = t * 2.25 - 0.68, r = t === 0 || t === 1 ? 0 : cos(v);
      const x = r * cos(a), z = r * sin(a), grain = t === 1 ? 0.5 : noise(i + k * 83, j);
      const dome = max(0, (sin(v) + 0.53) / 1.53);
      const line = x + 0.21 * z + 0.055 * sin(4 * z + k);
      const cut = min(abs(line - 0.41), abs(line), abs(line + 0.41));
      const score = max(0, 1 - cut * 11) * min(1, max(0, (dome - 0.69) * 6));
      const crust = 1 + 0.025 * sin(5 * a + k) + 0.023 * (grain - 0.5);
      const u = x * length * crust, w = z * width * crust;
      const y = base + height * dome + dome * (0.005 * sin(x * 9 + k) * cos(z * 6) + 0.005 * (grain - 0.5) - 0.018 * score);
      c.set(['#8b421e', '#a45424', '#7a381b', '#a65b2b', '#8e421c'][k]);
      const dust = max(0, grain + 0.2 * sin(9 * x + 4 * z) - 0.68) * dome;
      c.lerp(flour, dust * 0.75).lerp(crumb, score);
      point(d * cos(angle) + u * cos(yaw) - w * sin(yaw), y, d * sin(angle) + u * sin(yaw) + w * cos(yaw),
        (0.38 + 0.62 * dome) * (0.74 + 0.48 * grain));
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.94, side: THREE.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function grosserKessel(stange) { const g = new THREE.Group(); drehkoerper(g, [[0, 0], [0.24, 0.03], [0.4, 0.18], [0.44, 0.38], [0.39, 0.52], [0.45, 0.57], [0.41, 0.57], [0.34, 0.5], [0.34, 0.2], [0, 0.08]], '#3a3733', 0.55); if (stange) { kiste(g, 0.09, 0.09, 2.5, 0, 0.98, 0, '#7d5c3a'); for (const z of [-0.36, 0.36]) kiste(g, 0.03, 0.46, 0.03, 0, 0.76, z, '#2c2a28'); } return g; }
// Kapitel 3: Was die Leute herstellen, liegt da, wo sie arbeiten. Viele kleine Quader werden zu einem Netz, neu gebaut nur, wenn sich die Menge merklich ändert.
// Ein Material für alle: Körnung, Nässe und Schnee wie an den Bauten. Der vierte Farbwert sagt, wie viel Schnee liegen bleibt: 1 geschlossen, darunter in Flecken. Es gehört keinem allein, deshalb räumt weg() es nicht mit ab
let STOFF_ = null; const haufenstoff = () => STOFF_ ||= (() => {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, side: THREE.DoubleSide });
  m.colorNode = Fn(() => {
    const f = attribute('color', 'vec4'), p = positionWorld, q = vec2(p.x.add(p.y.mul(0.7)), p.z.sub(p.y.mul(0.5))), korn = texture(noiseTex, q.mul(1.9)).g.sub(0.5).mul(0.55).add(texture(noiseTex, q.mul(0.31)).g.sub(0.5).mul(0.45)), c = f.rgb.mul(korn.add(1)).toVar();
    If(U.snow.greaterThan(0.001), () => { const n = texture(noiseTex, q.mul(0.11)).g.mul(0.65).add(texture(noiseTex, q.mul(0.45)).g.mul(0.35)), t = f.a.oneMinus(); c.assign(mix(c, vec3(0.80, 0.86, 0.95), snowMask().mul(smoothstep(t.sub(0.07), t.add(0.05), n)).mul(0.94))); }); return c.mul(mix(float(1), float(0.74), U.wet.mul(float(1).sub(U.snow))));
  })(); return m;
})();
// Hochwasser: ein trüber Spiegel, der seine Tiefe aus dem Gelände kennt, darum läuft er flach aus statt in Kanten. Hält der Damm (trocken = 1), bleibt das Land dahinter trocken
function flutspiegel(w) {
  const K = landOf(w).nodes, m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, metalness: 0 }), rip = texture(rippleTex()), trocken = uniform(0), nN = property('vec3', 'flutNormal'), nE = property('vec3', 'flutSpiegel');
  m.colorNode = Fn(() => {
    const xz = positionWorld.xz.toVar(), V = normalize(cameraPosition.sub(positionWorld)).toVar(), n1 = texture(noiseTex, xz.mul(0.13)), n2 = texture(noiseTex, xz.mul(0.043).add(0.4)), damm = sin(xz.y.sub(30).div(34)).mul(7).add(78 + 9.2), zug = vec2(0.02, 0.10).mul(U.time); /* Mitte des Damms wie dammlinie(), die Nogat zieht nach Norden */
    const hinten = smoothstep(-0.9, -0.1, xz.x.sub(damm)).mul(smoothstep(DAMM.z0 - 12, DAMM.z0, xz.y)).mul(smoothstep(DAMM.z1 + 12, DAMM.z1, xz.y)).mul(trocken), d = positionWorld.y.sub(K.geo(xz).r).add(n1.g.sub(0.5).mul(0.10)).add(n2.g.sub(0.5).mul(0.08)).toVar();
    const r1 = rip.sample(xz.mul(0.115).add(zug)), r2 = rip.sample(xz.mul(0.36).add(zug.mul(2.2))), slope = r1.xy.sub(0.5).mul(0.34).add(r2.xy.sub(0.5).mul(0.26)), N = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar(), F = pow(max(dot(N, V), 0).oneMinus(), 4.2).mul(0.86).add(0.055).toVar(), rd = reflect(V.negate(), N).toVar();
    nN.assign(N); nE.assign(skyColor(normalize(vec3(rd.x, max(rd.y, 0.05), rd.z))).mul(F)); const col = mix(vec3(0.105, 0.092, 0.060), vec3(0.046, 0.052, 0.040), smoothstep(0.05, 0.9, d)).mul(n2.r.mul(0.4).add(0.8)); /* Lehm und Laub im Wasser */
    return vec4(col, float(1).sub(exp(max(d, 0).mul(-4.6))).mul(0.92).add(F.mul(0.3)).mul(smoothstep(0, 0.09, d)).mul(hinten.oneMinus()).clamp(0, 1));
  })();
  m.normalNode = transformNormalByViewMatrix(nN, cameraViewMatrix); m.roughnessNode = float(0.16); m.emissiveNode = nE; m.receivedShadowNode = shadowWithClouds;
  const q = new THREE.Mesh(new THREE.PlaneGeometry(150, 224, 1, 1).rotateX(-Math.PI / 2), m); q.renderOrder = 5; q.receiveShadow = true; q.userData.trocken = trocken; return q;
}
const weg = q => q.traverse(o => { o.geometry?.dispose(); if (o.material !== STOFF_) o.material?.dispose?.(); });
class Haufen {
  constructor() { this.P = []; this.C = []; this.c = new THREE.Color(); this.halt = 0.92; }
  eck(L, farbe, hell = 1) { this.c.set(farbe).multiplyScalar(hell); for (const v of L) { this.P.push(...v); this.C.push(this.c.r, this.c.g, this.c.b, this.halt); } return this; }
  quader(x, y, z, w, h, d, farbe, ry = 0) { // y = Unterkante
    const c = Math.cos(ry), s = Math.sin(ry), e = (a, b, q) => [x + a * w / 2 * c + q * d / 2 * s, y + b * h, z - a * w / 2 * s + q * d / 2 * c], v = (a, b, q, r) => [a, b, q, a, q, r], O = [[v(e(-1, 1, 1), e(1, 1, 1), e(1, 1, -1), e(-1, 1, -1)), 1.06], [v(e(-1, 0, 1), e(1, 0, 1), e(1, 1, 1), e(-1, 1, 1)), 0.94], [v(e(1, 0, -1), e(-1, 0, -1), e(-1, 1, -1), e(1, 1, -1)), 0.9], [v(e(1, 0, 1), e(1, 0, -1), e(1, 1, -1), e(1, 1, 1)), 0.97], [v(e(-1, 0, -1), e(-1, 0, 1), e(-1, 1, 1), e(-1, 1, -1)), 0.92]];
    for (const [q, h2] of O) this.eck(q, farbe, h2); return this;
  }
  platte(a, b, c, d, t, farbe, hell = 1) { // schräges Brett: vier Ecken der Oberseite, nach unten t dick
    if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) [b, d] = [d, b]; const u = p => [p[0], p[1] - t, p[2]]; this.eck([a, b, c, a, c, d], farbe, hell); for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) this.eck([p, u(p), u(q), p, u(q), q], farbe, hell * 0.86); return this;
  }
  huegel(x, y, z, r, h, farbe, sd) { const n = 9, f = i => { const a = i / n * Math.PI * 2, q = r * (0.85 + 0.3 * zufall(i % n + sd, 11)); return [[x + Math.cos(a) * q, y - 0.05, z + Math.sin(a) * q], [x + Math.cos(a) * q * 0.55, y + h * (0.6 + 0.2 * zufall(i % n + sd, 12)), z + Math.sin(a) * q * 0.55]]; }; for (let i = 0; i < n; i++) { const [a, b] = f(i), [c, d] = f(i + 1), hell = 0.9 + 0.2 * zufall(i + sd, 13); this.eck([a, b, d, a, d, c], farbe, hell).eck([b, [x, y + h, z], d], farbe, hell * 1.08); } return this; }
  netz() { if (!this.P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 4)); g.computeVertexNormals(); const m = new THREE.Mesh(g, haufenstoff()); m.castShadow = m.receiveShadow = true; return m; }
}
const TON = { lehm: '#8a6a45', masse: '#5f4a34', roh: '#a98c62', ziegel: ['#7f3b28', '#6f3222', '#8c4730'], stein: '#4a2a20', erde: '#574c30', gras: '#53592b', schilf: '#84703f', holz: '#7d5c3a', brett: ['#94774c', '#82663e', '#a18659', '#79603f', '#8c7550'], last: '#8b8577', rute: ['#6f5d40', '#85714c', '#5f5038'], damm: '#6b6a3c' };
export class KapitelView {
  constructor(scene, w) { this.w = w; this.scene = scene; this.g = new THREE.Group(); scene.add(this.g); this.m = new Map(); this.fieldLitters = w.flags.g ? new FieldLitters(this.g) : null; }
  update(a, zeit) {
    this.fieldLitters?.update(this.w, this.w.t + a);
    if (this.w.flags.g) return this.glocke(a); if (this.w.flags.ton) return this.ziegelei(zeit);
    const h = this.w.flags.h; if (!h) return;
    const T = this.w.t + (a || 0), da = new Set(), setz = (k, x, i) => {
      da.add(k);
      let q = this.m.get(k);
      if (!q) { q = schiff(i !== undefined); this.g.add(q); this.m.set(k, q); }
      const u = q.userData;
      if (i !== undefined && (T < u.t || this.w.t - u.t > 10)) u.n = undefined;
      if (u.n !== x) { u.v = u.n ?? x; u.n = x; u.t = this.w.t; }
      // Die Simulation rückt Schiffe nur alle zehn Takte weiter.
      const X = u.v + (x - u.v) * Math.min(1, (T - u.t) / 10);
      if (i !== undefined) return anlegen(q, i, X, T);
      q.position.set(X, -0.3 + 0.05 * Math.sin(zeit * 1.7), pregel(X));
      q.rotation.set(0.03 * Math.sin(zeit * 1.3), 0, 0);
    };
    (h.boote || []).forEach((_, i) => { const k = 'b' + i; da.add(k); let q = this.m.get(k); if (!q) { q = boot(); this.g.add(q); this.m.set(k, q); } const x = ANLEGER.x - 5 + (i % 3) * 4.2; q.position.set(x, -0.28 + 0.03 * Math.sin(zeit * 1.9 + i), pregel(x) - 5 + (i > 2 ? 2.2 : 0)); q.rotation.set(0.03 * Math.sin(zeit * 1.5 + i), 0.1 * ((i * 7) % 3 - 1), 0); });
    for (const s of h.schiff || []) setz('s' + s.id, s.x);
    if (h.los && !h.los.eis) for (let i = 0; i < 3; i++) {
      const k = 'a' + i;
      if (h.los.ph === 0) setz(k, h.los.x + i * 6, i);
      else if (this.m.has(k) && auslaufen(this.m.get(k), T)) da.add(k);
    }
    // Die beiden Pfahlplätze sind abgesteckt, bis dort ein Turm steht
    if (this.w.flags.bruecke0 && !h.bruecke) for (const k of ['n', 's']) { const [x, z] = BRUECKE[k]; if (this.w.blds.some(b => b.t === 'lookout' && Math.hypot(b.cx - x - 1, b.cz - z - 1) < 7)) continue; da.add('p' + k); if (!this.m.has('p' + k)) { const q = pfaehle(); q.position.set(x + 1, this.w.hAt(x + 1, z + 1), z + 1); this.g.add(q); this.m.set('p' + k, q); } }
    for (const [k, q] of this.m) if (!da.has(k)) { this.g.remove(q); weg(q); this.m.delete(k); }
  }
  // Kapitel 3: Lehmhaufen, Rohlinge unter dem Schilfdach, Ziegelstapel, Ofen, Uferdamm, Bretter auf der Mauer, Hochwasser und das Schiff aus Zantir
  ziegelei(zeit) {
    const w = this.w, g = w.flags.ton, H = (x, z) => w.hAt(x, z), D = this.tag = ausZahl(heute(w)), da = new Set(), teil = (k, wert, bau) => { da.add(k); let q = this.m.get(k); if (q && q.userData.wert === wert) return q; if (q) { this.g.remove(q); weg(q); } q = new THREE.Group(); const h = new Haufen(); bau(h, q); const n = h.netz(); if (n) q.add(n); q.userData.wert = wert; this.g.add(q); this.m.set(k, q); return q; };
    if (w.flags.surveyLine) teil('surveyLine', 1, h => {
      const [x, z] = HOEFE[0], hemp = '#dfbe82';
      const stake = (dx, dz, angle) => {
        const base = H(x + dx, z + dz), top = base + 0.44;
        h.quader(x + dx, base - 0.12, z + dz, 0.068, 0.69, 0.068, TON.holz, angle);
        for (const y of [-0.021, 0, 0.021]) h.quader(x + dx, top + y, z + dz, 0.092, 0.019, 0.092, hemp, angle);
        return new THREE.Vector3(x + dx, top, z + dz);
      };
      const a = stake(1.34, 5.32, 0.23), b = stake(3.63, 6.26, -0.34);
      const edge = (t, side) => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 0.009 - 0.28 * t * (1 - t), a.z + (b.z - a.z) * t + side * 0.01];
      for (let i = 0; i < 16; i++) {
        const u = i / 16, v = (i + 1) / 16;
        h.platte(edge(u, -1), edge(u, 1), edge(v, 1), edge(v, -1), 0.018, hemp);
      }
    });
    const beste = this.grube = ['grubeC', 'grubeB', 'grubeA'].find(k => (g.probe[k] || 0) >= 100); if (beste) teil('lehm', beste + Math.ceil(g.lehm / 20), h => { const o = ORTE3[beste], n = Math.ceil(g.lehm / 20); for (let i = 0; i < n; i++) { const x = o.x - 6 + (i % 4) * 3.1, z = o.z - 6.5 - (i >> 2) * 2.4; h.huegel(x, H(x, z), z, 1.25, 0.75, TON.lehm, i); } });
    teil('masse', Math.ceil(g.masse / 25), h => { const o = ORTE3.sumpf, n = Math.ceil(g.masse / 25); for (let i = 0; i < n; i++) { const x = o.x + 6.5 + (i % 2) * 2.2, z = o.z - 4 + (i >> 1) * 2.4; h.huegel(x, H(x, z), z, 1.1, 0.42, TON.masse, 20 + i); } });
    teil('roh', Math.ceil(g.roh / 6), h => { const { x, z } = ORTE3.streich, X = x - 8, y = H(X, z - 2); for (const [a, c] of [[-1.7, -4], [1.7, -4], [-1.7, 0], [1.7, 0], [-1.7, 4], [1.7, 4]]) h.quader(X + a, y, z - 2 + c, 0.14, a < 0 ? 1.25 : 1.25, 0.14, TON.holz); const f = [y + 1.25, y + 2.05], Z0 = z - 6.6, Z1 = z + 2.6; for (const s of [-1, 1]) for (let l = 0; l < 6; l++) for (let i = 0; i < 26; i++) { const z0 = Z0 + (Z1 - Z0) * i / 26, z1 = Z0 + (Z1 - Z0) * (i + 1.25) / 26, u = l / 6, v = (l + 1.35) / 6, aus = 0.07 * zufall(i + l * 31, 71 + s), P = (t, z, d) => [X + s * (2.25 - 2.25 * t), f[0] + (f[1] - f[0]) * t + d, z], d = 0.05 + 0.03 * zufall(i * 3 + l, 72); h.eck([P(u - aus, z0, d), P(u - aus * 0.6, z1, d), P(Math.min(1, v), z1, 0), P(u - aus, z0, d), P(Math.min(1, v), z1, 0), P(Math.min(1, v), z0, 0)], TON.schilf, 0.62 + 0.42 * zufall(i * 7 + l * 13, 73 + s) - (l === 0 ? 0.08 : 0)); } for (let i = 0; i < 12; i++) h.quader(X, f[1] - 0.01, Z0 + (Z1 - Z0) * (i + 0.5) / 12, 0.42, 0.09, 0.84, TON.schilf, 0.05 * (i % 3 - 1)); const n = Math.min(14, Math.ceil(g.roh / 6)); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) h.quader(X - 1.1 + (i % 2) * 2.2, y + k * 0.17, z - 5.8 + (i >> 1) * 1.25, 1.5 - k * 0.1, 0.15, 0.4, TON.roh, 0.04 * (k - 1)); });
    teil('ziegel', Math.min(16, Math.ceil(g.ziegel / 8)), h => { const n = Math.min(16, Math.ceil(g.ziegel / 8)), o = ORTE3.bau; for (let i = 0; i < n; i++) { const x = o.x + 7 + (i % 4) * 1.7, z = o.z - 9 - (i >> 2) * 1.5, y = H(x, z); for (let k = 0; k < 7; k++) for (let j = 0; j < 4; j++) h.quader(x + (k % 2 ? 0 : (j - 1.5) * 0.31), y + k * 0.115, z + (k % 2 ? (j - 1.5) * 0.235 : 0), k % 2 ? 1.2 : 0.29, 0.105, k % 2 ? 0.215 : 0.92, TON.ziegel[Math.floor(zufall(i * 9 + k, j) * 3)], (zufall(i, k + j) - 0.5) * 0.04); } });
    teil('ofen', 1, h => { const { x, z } = ORTE3.ofen, X = x + 6.5, y = H(X, z) - 0.05, L = 12; for (let k = 0; k < L; k++) { const n = 0.012 * k; for (let j = 0; j < 6; j++) { const v = k % 2 ? 0.25 : 0, u = (j - 2.5 + v) * 0.5; for (const s of [-1, 1]) { if (Math.abs(u) < 1.5) h.quader(X + u, y + k * 0.13, z + s * (1.25 - n), 0.48, 0.122, 0.3, TON.ziegel[Math.floor(zufall(k * 7 + j, s + 2) * 3)]); if (Math.abs(u) < 1.2 && !(s < 0 && k < 5 && Math.abs(Math.abs(u) - 0.55) < 0.3)) h.quader(X + s * (1.5 - n), y + k * 0.13, z + u, 0.3, 0.122, 0.48, TON.ziegel[Math.floor(zufall(k * 5 + j, s + 7) * 3)]); } } }
      h.quader(X, y, z, 2.75, 1.5, 2.3, '#2a1712'); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) h.quader(X - 1.05 + i * 0.52, y + 1.5 + 0.05 * zufall(i, j + 50), z - 0.8 + j * 0.53, 0.46, 0.09, 0.47, TON.ziegel[(i * 3 + j) % 3], (zufall(i, j) - 0.5) * 0.12); for (const [a, c] of [[-1.62, -1.38], [-1.62, 1.38], [1.62, -1.38], [1.62, 1.38]]) { h.quader(X + a, y, z + c, 0.44, 1.1, 0.44, TON.ziegel[1]); h.quader(X + a * 0.97, y + 1.1, z + c * 0.97, 0.32, 0.3, 0.32, TON.ziegel[0]); }
      for (let i = 0; i < 9; i++) { const w0 = 0.35 + i * 0.5; h.huegel(X + 0.5 + Math.cos(w0 - 1) * 2.1, y, z + Math.sin(w0 - 1) * 1.9, 0.62, 0.34, TON.erde, i); } for (let i = 0; i < 9; i++) h.quader(X - 3.1 + (i % 2) * 0.1, y + (i / 3 | 0) * 0.17, z + 1.7 + (i % 3) * 0.19, 1.0, 0.16, 0.17, TON.holz, 0.06 * (i % 3 - 1)); });
    const hoch = g.damm || 0; teil('damm', hoch, h => { // Der Damm selbst ist Gelände (zeigeDamm). Am Fuß der Wasserseite halten Reisigbündel und kurze Pflöcke die Erde, flach genug zum Darübersteigen
      h.halt = 0.6; let vor = null; for (let z = DAMM.z0 + 0.5, i = 0; z < DAMM.z1; z += 0.8, i++) { const t = dammhoch(hoch, z); if (t < 0.05) { vor = null; continue; } const x = dammlinie(z) - 1.5 + 0.12 * (zufall(i, 81) - 0.5), y = H(x, z), p = [x, y, z]; if (i % 2) h.quader(x - 0.13, y - 0.1, z, 0.06, 0.27 + 0.07 * zufall(i, 82), 0.06, TON.holz, zufall(i, 83)); if (vor) { const dx = x - vor[0], dz = z - vor[2], l = Math.hypot(dx, dz), a = Math.atan2(dx, dz); for (const [b, c, d] of [[-0.05, -0.02, 0.12], [0.07, 0.01, 0.12], [0.01, 0.08, 0.1]]) h.quader((x + vor[0]) / 2 + b, (y + vor[1]) / 2 + c, (z + vor[2]) / 2, d, d, l + 0.2 * zufall(i, 84 + c * 100), TON.rute[Math.floor(zufall(i * 3, 85 + b * 100) * 3)], a + 0.05 * (zufall(i, 86) - 0.5)); } vor = p; } });
    const gedeckt = (D.monat >= 9 && g.deck === D.jahr) || (D.monat <= 2 && g.deck === D.jahr - 1), F = []; if (gedeckt) for (let z = BAU.z0; z <= BAU.z1; z++) for (let x = BAU.x0; x <= BAU.x1; x++) { const i = w.idx(x, z); if (w.wk[i] > 1 && w.wown[i] === 0) F.push([x, z, w.top[i], x === BAU.x0 ? -1 : x === BAU.x1 ? 1 : 0, z === BAU.z0 ? -1 : z === BAU.z1 ? 1 : 0]); }
    teil('bretter', gedeckt ? F.length : 0, h => { // ein Pultdach aus Brettern: oben lehnt es an den Zinnen, unten steht es auf Stützen, Leisten halten es im Wind. An den Ecken liegt ein flacher Deckel mit Steinen
      h.halt = 0.55; for (const [x, z, y, nx, nz] of F) { const a = i => zufall(x * 7 + z * 3, 41 + i), holz = i => TON.brett[Math.floor(a(i) * 5)]; if (nx && nz) { for (let i = 0; i < 3; i++) h.quader(x + 0.5 - nx * 0.16, y + 0.4 + 0.02 * a(i), z + 0.5 + nz * (0.02 - i * 0.24), 0.78, 0.045, 0.23, holz(i), (a(i + 3) - 0.5) * 0.08); h.quader(x + 0.42, y + 0.45, z + 0.5, 0.26, 0.12, 0.2, TON.last, a(7) * 3); continue; }
        const tx = -nz, tz = nx, P = (u, l, hoch) => [x + 0.5 + nx * u + tx * l, y + hoch, z + 0.5 + nz * u + tz * l], dach = u => 0.36 + u * 0.95; for (let i = 0; i < 3; i++) { const o = 0.18 - i * 0.2, u = o - 0.24, l = 0.52 + 0.05 * a(i), v = 0.05 * (a(i + 3) - 0.5), hub = 0.03 * (3 - i) * 0.4; h.platte(P(o, v - l, dach(o) + hub), P(o, v + l, dach(o) + hub), P(u, v + l, dach(u) + hub), P(u, v - l, dach(u) + hub), 0.035, holz(i), 0.94 + 0.12 * a(i + 6)); }
        h.platte(P(0.17, -0.47, dach(0.17) + 0.07), P(0.17, -0.4, dach(0.17) + 0.07), P(-0.45, -0.4, dach(-0.45) + 0.055), P(-0.45, -0.47, dach(-0.45) + 0.055), 0.03, TON.holz); h.quader(...P(-0.36, 0, -0.02), 0.06, dach(-0.36), 0.06, TON.holz); } });
    const nest = (g.steht || 0) > 30 && (D.jahr > 1278 || (D.jahr === 1278 && D.monat >= 8)) && w.wk[w.idx(BAU.x0, BAU.z0 + 8)] > 1 ? 1 : 0; teil('nest', nest, h => { if (!nest) return; const x = BAU.x0 + 0.5, z = BAU.z0 + 8.5, y = w.top[w.idx(BAU.x0, BAU.z0 + 8)] + 0.5; for (let i = 0; i < 26; i++) { const a = zufall(i, 61) * 6.3, q = 0.2 + 0.26 * zufall(i, 62); h.quader(x + Math.cos(a) * q, y + 0.24 * zufall(i, 63), z + Math.sin(a) * q, 0.55, 0.045, 0.045, i % 3 ? '#6a5236' : '#84694a', a + 1.57 + zufall(i, 64) - 0.5); } });
    // Hochwasser: Ein zweiter Wasserspiegel steigt Ende März und fällt bis Mai. Der Damm hält ihn draußen oder nicht
    const n = D.monat === 3 ? D.tag - 15 : D.monat === 4 ? D.tag + 16 : D.monat === 5 ? D.tag + 46 : 0, welle = D.jahr > 1276 && D.jahr < 1281 && n > 0 && n < 62 ? Math.sin(Math.min(1, n / 62) * Math.PI) ** 0.7 : 0, p = ({ 1277: 1.1, 1278: 1.6, 1279: 1.4, 1280: 2.1 }[D.jahr] || 0) * ({ 1: 0.8, 3: 1.2 }[w.opt.difficulty] || 1), ueber = p > g.ufer, stand = welle > 0.02 ? WATER_Y + welle * (0.5 + Math.max(0, p - 0.6) / 3) : WATER_Y; // stand: so hoch wie im Text (Stiefelrand, Oberschenkel, Gürtel), 3 m je Kachel, die Wiese liegt 1,5 m über dem Fluss
    if (welle > 0.02) { da.add('flut'); let q = this.m.get('flut'); if (!q) { q = flutspiegel(w); this.g.add(q); this.m.set('flut', q); } q.userData.trocken.value = ueber ? 0 : 1; q.position.set(80, stand + 0.01 * Math.sin(zeit * 0.9), 112); }
    if (w.flags.zantir && !w.flags.zantirWeg) { da.add('kahn'); let q = this.m.get('kahn'); if (!q) { q = schiff(0); const h = new Haufen(); for (let i = 0; i < 6; i++) h.quader(-1.1 + (i % 3) * 1.1, 0.25, i > 2 ? 0.35 : -0.35, 0.8, 0.5, 0.55, TON.ziegel[i % 3]); q.add(h.netz()); this.g.add(q); this.m.set('kahn', q); } q.position.set(nogat3(106) + 3.2, stand - 0.02 + 0.03 * Math.sin(zeit * 1.6), 104); q.rotation.set(0.02 * Math.sin(zeit * 1.2), Math.PI / 2, 0); }
    for (const [k, q] of this.m) if (!da.has(k)) { this.g.remove(q); weg(q); this.m.delete(k); }
  }
  glocke(a) {
    const w = this.w, g = w.flags.g, da = new Set(), hin = (k, bau, x, y, z, ry = 0) => { da.add(k); let q = this.m.get(k); if (!q) { q = bau(); this.g.add(q); this.m.set(k, q); } q.position.set(x, y, z); q.rotation.y = ry; };
    if (g.litterStart != null) hin('litter', makeLitter, 0, 0, 0);
    if (w.flags.korb && g.akt < 3 && !(g.los && g.np > 2)) hin('korb', brotkorb, TOR2[0] - 2, w.hAt(TOR2[0] - 2, TOR2[1]), TOR2[1]);
    const T = g.trupp && !g.trupp.aus ? g.trupp.ids.map(i => w.unit(i)).filter(u => u && u.hp > 0) : [];
    if (T.length > 1) { const [p, q] = T, f = u => [u.ox + (u.x - u.ox) * a, u.oz + (u.z - u.oz) * a], [x0, z0] = f(p), [x1, z1] = f(q), x = (x0 + x1) / 2, z = (z0 + z1) / 2, traegt = Math.hypot(x1 - x0, z1 - z0) < 3.2; hin(traegt ? 'kesselS' : 'kessel', () => grosserKessel(traegt), x, w.hAt(x, z) + (traegt ? 0.12 : 0), z, Math.atan2(x1 - x0, z1 - z0)); }
    else if (g.kesselGut) hin('kessel', () => grosserKessel(false), GLOCKE[0] - 5, w.hAt(GLOCKE[0] - 5, GLOCKE[1] + 1), GLOCKE[1] + 1);
    for (const [k, q] of this.m) if (!da.has(k)) { this.g.remove(q); weg(q); this.m.delete(k); }
  }
  // Feuer in den Werken und im Lager der Kreuzfahrer, in der Nacht vom 21. auf den 22. Januar
  quellen(E) {
    const t = this.w.flags.ton; if (t && (t.h?.ofen || 0) > 0 && t.roh > 0 && t.holz > 0.2) { const { x, z } = ORTE3.ofen, y = this.w.hAt(x + 6.5, z); E.push({ id: 582e4, kind: 'fire', x: x + 4.7, y, z, s: 0.36 }, { id: 5820001, kind: 'chimney', x: x + 6.5, y: y + 2.3, z, s: 1.5 }); }
    const n = this.w.flags.h?.nacht; if (!n || n.ph !== 0) return; const setz = (id, x, z, s) => E.push({ id, kind: 'fire', x, y: this.w.hAt(x, z), z, s });
    n.feuer.forEach((f, i) => { if (!f.aus) setz(58e5 + i, f.x + 2.6, f.z + 2.4, this.w.t - f.f > 20 ? 0.2 : 0.42); }); for (let i = 0; i < 8; i++) setz(581e4 + i, 44 + Math.cos(i * 2.4) * (3 + i), 58 + Math.sin(i * 2.4) * (3 + i), 0.4);
  }
  figuren(add, o, ANIM, T, figures) {
    this.fieldLitters?.draw(this.w, add, ANIM, figures);
    const w = this.w, h = w.flags.h, g = w.flags.g;
    if (g?.litterStart != null) carryLitter(this.m.get('litter'), w, (T - g.litterStart) / 10, add, ANIM);
    if (g && g.akt > 1) { // der Blinde an der Tür der Kapelle, und wer bei ihm bleibt
      o.team = undefined; o.tracht = undefined; o.carry = null; o.rank = 0; o.style = undefined; o.fade = 0; o.scale = 0.97; o.seed = 0.37; o.id = 7e6; const [x, z] = GLOCKE;
      if (!g.stagedBrother && !(g.akt === 4 && g.reihe?.aus)) {
        // Grey beard and tonsure, resting on the staff in the monk's quiet idle.
        add('monk', x - 0.4, w.hAt(x - 0.4, z + 0.6), z + 0.6, 0.3, ANIM.idle, T / 10, { ...o, seed: 0.1, style: 1 });
      }
      if (!g.stagedWounded && g.akt === 4 && w.flags.buch['kap2.verwundete'] === 'geblieben') for (let i = 0; i < 4; i++) { o.seed = zufall(i, 1); o.id = 7e6 + 1 + i; const a = x - (i ? 1.5 + (i % 2) * 0.9 : 1.1), b = z + (i ? 1.2 + (i >> 1) * 1.1 : 0.6); add('militia', a, w.hAt(a, b), b, i ? 1.2 + i : 0.9, i ? ANIM[LIEGT[i % LIEGT.length]] ?? 0 : ANIM.idle, i ? 9 : T / 10, o); } // einer steht neben ihm und zählt mit
    }
    const t = w.flags.ton; if (t) {
      const D = this.tag; if (!D) return; o.team = undefined; o.tracht = undefined; o.carry = null; o.rank = 0; o.style = undefined; o.fade = 0; o.scale = 1;
      if ((t.steht || 0) > 30 && D.jahr >= 1278 && D.monat >= (D.jahr === 1278 ? 8 : 4) && D.monat <= 8) for (let i = 0; i < 2; i++) { const x = BAU.x0 + 0.5, z = BAU.z0 + 8.3 + i * 0.4, k = w.idx(x | 0, z | 0); if (w.wk[k] > 1) { o.id = 7000200 + i; o.seed = 0.2 + i * 0.5; o.scale = 1.25; add('heron', x + (i ? 0.12 : -0.1), w.top[k] + 0.78, z, 1 + i * 2.4, ANIM.idle, T / 10 + i * 3, o); } }
      if (t.ein) for (let i = 0; i < 9; i++) { const s = (T - (t.ein - 250) - i * 9) * 0.12, q = s > 0 ? unterwegs([[146, 112], [138, 110.6], [130, 110.5], [124, 110]], s) || [123.4 - (i % 3) * 0.9, 109.4 + (i / 3 | 0) * 0.9, 4.7] : null; if (!q) continue; const steht = !unterwegs([[146, 112], [138, 110.6], [130, 110.5], [124, 110]], s); o.id = 7000210 + i; o.seed = zufall(i, 1); o.scale = 1; const x = q[0] + (steht ? 0 : (i % 2 - 0.5) * 0.5), z = q[1]; add(i === 8 ? 'chicken' : 'priest', x, w.hAt(x, z), z, q[2], steht ? ANIM.idle : ANIM.walk, T / 10 + i, o); } // acht Brüder und ein Huhn
      return;
    }
    if (!h) return;
    if (h.los && !h.los.eis) for (let i = 0; i < 3; i++) {
      const q = this.m.get('a' + i);
      if (q) besatzung(q, i, w, T, add, ANIM);
    }
    const setz = (i, x, z, yaw, an) => { o.team = undefined; o.tracht = undefined; o.carry = null; o.rank = 0; o.style = undefined; o.fade = 0; o.seed = zufall(i, 1); const wer = WER(i); o.scale = wer === 'child' ? 0.92 : 0.94 + 0.12 * zufall(i, 2); o.id = 7e6 + i; add(wer, x, w.hAt(x, z), z, yaw, ANIM[an] ?? 0, T / 10 + zufall(i, 3) * 5, o); };
    for (const k in ZUG) {
      const Z = ZUG[k], offen = w.flags.fragen?.some(q => q.id.replace('2', '') === k), L = h.leute?.k === k ? h.leute : null; if (!offen && !L) continue; const los = L ? T - L.t - (Z.warte[L.v] || 0) : -1;
      for (let i = 0; i < Z.n; i++) {
        const x = Z.x + (zufall(i, 4) - 0.5) * 2 * Z.b, z = Z.z + (zufall(i, 5) - 0.5) * 2 * Z.t, s = (los - zufall(i, 6) * 90) * GANG * (0.85 + 0.3 * zufall(i, 7)); if (s <= 0) { setz(i, x, z, (k === 'hinaus' ? Math.PI : 0) + (zufall(i, 8) - 0.5) * 1.6, 'idle'); continue; }
        const e = (zufall(i, 9) - 0.5) * 2.4, q = unterwegs([[x, z], ...Z.wege[L.v]], s); if (q) setz(i, q[0] + Math.cos(q[2]) * e * Math.min(1, s / 6), q[1] - Math.sin(q[2]) * e * Math.min(1, s / 6), q[2], 'walk');
      }
    }
    const n = h.nacht; if (h.akt === 2 && n?.ph === 1 && !n.verschlafen && w.flags.buch['kap1.kalgen'] !== 'geräumt') for (let i = 0; i < 24; i++) { // die Familien gehen, solange das Dorf gehalten wird
      const s = (n.halt - i * 24) * GANG, x = DOERFER.kalgen[0] - 5 + zufall(i, 4) * 8, z = DOERFER.kalgen[1] + 5 + zufall(i, 5) * 4, q = s > 0 ? unterwegs([[x, z], [WALD.x + 8, WALD.z - 2]], s) : [x, z, zufall(i, 8) * 6]; if (q) setz(100 + i, q[0], q[1], q[2], s > 0 ? 'walk' : 'idle'); }
  }
  dispose() { this.fieldLitters?.dispose(); weg(this.g); this.scene.remove(this.g); this.m.clear(); }
}
