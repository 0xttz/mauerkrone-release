// Kulisse und Geraet des Fechtbodens: gedielter Kampfplatz, gestampfter Hof, Laubengang mit Fechthaus, Schranken, Uebungspfahl, Zielscheibe, Uebungsmauer, Feuergrube.
//   const D = requisiten(gruppe, material, { Y, H, ORTE, MITTE, BODEN });  D.frame(dt)  D.stoss('pfahl', figur, wucht)  D.mauerHoehe  D.hoch(x, z)
// Alles steht in Weltkoordinaten auf Hofhoehe Y und ist zu wenigen Netzen zusammengefasst. Farben nach docs/KUNST.md, Abschnitt 4: Herrschaftsfarbe nur an Tuch und Schild.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, attribute, varying, texture, uv, positionWorld, normalWorldGeometry, vec2, vec3, float, mix, smoothstep, clamp, max, min, abs, length, dFdx, dFdy, sin, dot } from '../../lib/three.tsl.js';
import { Mesher, LAY, lin } from '../render/kit.js';
import { bumpFrom, makeBuildMaterial } from '../render/material.js';
import { noiseTex, shadowWithClouds } from '../render/atmos.js';
import { fbm, vnoise } from '../core/noise.js';
import { hash2 } from '../core/rng.js';

const { sin: S, cos: C, PI, min: mn, max: mx, hypot, round, floor, exp } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z), T = (hex, lay) => ({ c: lin(hex), lay }), k = (o, f) => ({ ...o, c: o.c.map(v => v * f) });
const EICHE = T('#5a4a3a', LAY.TIMBER), HELL = T('#74614c', LAY.TIMBER), HOLZ = T('#7b6044', LAY.TIMBER), BLASS = T('#94805f', LAY.TIMBER), GRAU = T('#7d7466', LAY.TIMBER), BRETT = T('#7d7466', LAY.PLANKS), BRUCH = T('#8f8675', LAY.RUBBLE), QUADER = T('#a0967f', LAY.ASHLAR), SOCKEL = T('#6f695d', LAY.RUBBLE), LEHM = T('#a5936f', LAY.PLASTER);
const STROH = T('#a8935a', LAY.STRAW), STROHALT = T('#8f7d54', LAY.STRAW), SEIL = T('#a1906c', LAY.CLOTH), LEINEN = T('#b8ad92', LAY.CLOTH), LEDER = T('#6e4a30', LAY.CLOTH), EISEN = T('#4a4c50', LAY.METAL), STAHL = T('#9a9da0', LAY.METAL), SCHINDEL = T('#6b6052', LAY.SHINGLE), SCHINDELALT = T('#5f564a', LAY.SHINGLE), FELS = T('#77736a', LAY.ROCK), RUSS = T('#2b2724', LAY.TIMBER);
const TUCH = { c: [0.92, 0.88, 0.84], lay: LAY.CLOTH, team: 1 }; // Herrschaftsfarbe, etwas ausgeblichen

// ---------- Hof: Lage des Laubengangs und der Schranken ----------
export const GANG = { x0: 28.6, x1: 52.4, vorn: 38.3, hinten: 34.6, boden: 0.07, tueren: [36.9, 50.35] }, HAUS = { x0: 27.6, x1: 53.4, z0: 29.2, z1: 34.6, wand: 4.6, first: 7.4 };
const FELDER = 10, FB = (GANG.x1 - GANG.x0) / FELDER, OFFEN = new Set([4, 8]); // Felder ohne Gelaender: dort tritt man auf den Platz

// ---------- Boden ----------
let HOLZTEX = null;
// Holz aus der Naehe: 2,4 Einheiten laengs, 0,84 quer. RGB = Faktor um 0,5, A = Hoehe
function holzTex() {
  if (HOLZTEX) return HOLZTEX; const N = 512, d = new Uint8Array(N * N * 4), aeste = [[0.16, 0.22], [0.58, 0.71], [0.83, 0.38], [0.37, 0.52]], w = new Float32Array(128 * 128), q = new Float32Array(128 * 128); let o = 0;
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { w[y * 128 + x] = fbm(x / 128 * 4, y / 128 * 8, 3, 5, 4) - 0.5; q[y * 128 + x] = fbm(x / 128 * 8, y / 128 * 16, 3, 41, 8); } // Verzug der Jahre und Flecken in grobem Raster, dazwischen geglaettet
  const gl = (a, u, v) => { const x = u * 128, y = v * 128, i = x | 0, j = y | 0, f = x - i, g = y - j, A = a[(j & 127) * 128 + (i & 127)], B = a[(j & 127) * 128 + ((i + 1) & 127)], D = a[((j + 1) & 127) * 128 + (i & 127)], E = a[((j + 1) & 127) * 128 + ((i + 1) & 127)]; return A + (B - A) * f + (D - A) * g + (A - B - D + E) * f * g; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let r = v * 13 + gl(w, u, v) * 3.4, ast = 0; for (const [a, b] of aeste) { let dx = Math.abs(u - a), dy = Math.abs(v - b); dx = mn(dx, 1 - dx) * 2.4; dy = mn(dy, 1 - dy) * 0.84; const e = hypot(dx * 0.42, dy); r += 1.9 * exp(-e * e * 1400) + 0.7 * exp(-e * e * 220); ast = mx(ast, 1 - mn(1, mx(0, (e - 0.012) / 0.012))); }
    const jahr = 0.5 + 0.5 * S(r * 2 * PI), faser = vnoise(u * 16, v * 256, 7, 16), fein = vnoise(u * 64, v * 512, 9, 64), riss = mx(0, 1 - Math.abs(vnoise(u * 6, v * 48, 3, 6) - 0.5) * 26) * (gl(q, u, v) > 0.5 ? mn(1, (gl(q, u, v) - 0.5) * 9) : 0), fl = gl(q, v, u);
    const l = 0.80 + 0.17 * jahr * jahr + 0.20 * (faser - 0.5) + 0.16 * (fein - 0.5) + 0.22 * (fl - 0.5) - 0.42 * riss - 0.38 * ast, h = 0.62 + 0.10 * jahr + 0.22 * (faser - 0.5) + 0.12 * (fein - 0.5) - 0.55 * riss - 0.14 * ast, m = 0.05 * (fl - 0.5) + 0.05 * ast;
    d[o++] = mx(0, mn(255, l * (1 + m) * 127.5)); d[o++] = mx(0, mn(255, l * 127.5)); d[o++] = mx(0, mn(255, l * (1 - m) * 127.5)); d[o++] = mx(0, mn(255, h * 255));
  }
  const t = HOLZTEX = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const rauschen = (p, s) => texture(noiseTex, p.mul(s)), KREIDE = lin('#c9c2ae'), MEHL = lin('#a98f5e'), ERDE = lin('#5e4c38'), GRAUH = lin('#857a69');
const v3 = c => vec3(c[0], c[1], c[2]);
function dielenMaterial(mitte, pf) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), H = holzTex(), t = texture(H, uv()), o = varying(attribute('ort', 'vec4')), p = positionWorld.xz.sub(vec2(mitte.x, mitte.z));
  const hx = texture(H, uv().add(dFdx(uv()))).a.sub(t.a), hy = texture(H, uv().add(dFdy(uv()))).a.sub(t.a);
  const abgewetzt = Fn(() => { const n = rauschen(positionWorld.xz, 0.083); return smoothstep(4.9, 1.0, length(p.mul(vec2(0.80, 1.12))).add(n.r.sub(0.5).mul(4.2)).add(n.g.sub(0.5).mul(1.6))); });
  m.colorNode = Fn(() => {
    const n1 = rauschen(positionWorld.xz, 0.083).toVar(), n2 = rauschen(positionWorld.xz.add(3.7), 0.31).toVar(), n3 = rauschen(positionWorld.xz.add(9.1), 1.13).toVar(), w = abgewetzt().toVar(), h = t.a.toVar(), c = attribute('color', 'vec3').mul(t.rgb.mul(2)).toVar();
    c.assign(mix(mix(c, v3(GRAUH).mul(t.rgb.mul(2)), 0.42), c, w)); // aussen vergraut, innen von Sohlen und Schweiss dunkel
    c.mulAssign(mix(vec3(0.96), vec3(0.60, 0.555, 0.50), w)); c.mulAssign(n2.r.mul(0.42).add(0.79));
    const scheu = smoothstep(0.60, 0.72, texture(noiseTex, vec2(p.x.mul(0.10).add(p.y.mul(0.33)), p.y.mul(0.09).sub(p.x.mul(0.9)))).g).mul(smoothstep(0.52, 0.72, h)).mul(w); c.mulAssign(scheu.mul(0.75).add(1)); // Schrammen von Sohlen und Klingen
    const fleck = smoothstep(0.64, 0.74, n2.g.mul(0.5).add(n1.g.mul(0.5))); c.mulAssign(fleck.mul(-0.34).add(1));
    const rand = min(float(7).sub(abs(p.x)), float(5).sub(abs(p.y))), erde = smoothstep(1.15, 0.0, rand.add(n2.r.sub(0.5).mul(1.8))).mul(smoothstep(0.80, 0.42, h.add(n3.g.sub(0.5).mul(0.5)))); c.assign(mix(c, v3(ERDE).mul(n3.r.mul(0.6).add(0.75)), erde.mul(0.8))); // hereingetragene Erde sammelt sich in den Fugen
    const q = length(positionWorld.xz.sub(vec2(pf[0], pf[1]))), span = smoothstep(1.65, 0.15, q.add(n2.r.sub(0.5).mul(2.2))).mul(smoothstep(0.40, 0.60, n3.g.add(h.oneMinus().sub(0.4).mul(0.5)))).mul(0.62).toVar(); c.assign(mix(c, v3(MEHL).mul(n3.r.mul(0.5).add(0.72)), span)); // Saegemehl und Haecksel um den Pfahl
    const r = length(p), strich = max(smoothstep(0.034, 0.017, abs(r.sub(2.62))), max(smoothstep(0.024, 0.012, abs(p.x)).mul(smoothstep(0.23, 0.21, abs(r.sub(2.62)))), smoothstep(0.024, 0.012, abs(p.y)).mul(smoothstep(0.23, 0.21, abs(r.sub(2.62)))))); // Kreidekreis mit vier Marken
    const kreide = strich.mul(smoothstep(0.34, 0.62, n3.r.mul(0.55).add(h.mul(0.55)))).mul(smoothstep(0.30, 0.52, n2.g.add(0.08))).mul(0.62).toVar(); c.assign(mix(c, v3(KREIDE), kreide));
    const a = vec2(abs(o.x).sub(o.z), abs(o.y).sub(0.105)), nd = length(a), nagel = smoothstep(0.0135, 0.0105, nd), rost = smoothstep(0.05, 0.012, length(a.mul(vec2(0.4, 1)))); c.mulAssign(rost.mul(-0.38).add(1)); c.assign(mix(c, vec3(0.045, 0.042, 0.04), nagel));
    return c.mul(o.w.mul(-0.94).add(1));
  })();
  m.normalNode = bumpFrom(hx, hy, float(0.011)); m.roughnessNode = Fn(() => clamp(mix(float(0.90), float(0.62), abgewetzt()).sub(t.a.sub(0.6).mul(0.25)), 0.3, 1))(); m.receivedShadowNode = shadowWithClouds; return m;
}
// Dielen mit gefasten Kanten, jede mit eigenem Ton, eigener Hoehe und eigener Stelle im Holz
function dielen({ w, d }) {
  const pos = [], nor = [], tu = [], col = [], ort = [], X = w / 2, Z = d / 2, n = round(d / 0.40), b = d / n, F = 0.007, TON = [lin('#74614c'), lin('#7b6044'), lin('#69573f'), lin('#857358')]; let s = 7; const rnd = () => hash2(s++, 3, 77);
  const quad = (P, nx, ny, nz, c, L, cx, cz, u0, v0) => { for (const i of [0, 1, 2, 0, 2, 3]) { const [x, y, z] = P[i]; pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c[0], c[1], c[2]); tu.push(u0 + (x - cx) / 2.4, v0 + (z - cz) / 0.84 + y * 0.6); ort.push(x - cx, z - cz, L / 2 - 0.085, L > 90 ? 1 : 0); } };
  for (let i = 0; i < n; i++) { let x = -X, e = 0; while (x < X - 0.01) {
    let L = mn(X - x, 2.4 + rnd() * 2.4 - (e++ ? 0 : (i % 3) * 0.8)); if (X - x - L < 0.7) L = X - x; const cx = x + L / 2, cz = -Z + b * (i + 0.5), f = 0.80 + rnd() * 0.34, T0 = TON[floor(rnd() * 4)], c = T0.map(v => v * f), g = 0.004 + rnd() * 0.007, hw = L / 2 - g * 0.6, hd = b / 2 - g, t = rnd() * 0.006 - 0.003, k1 = (rnd() - 0.5) * 0.004, u0 = rnd(), v0 = rnd(), D = c.map(v => v * 0.45), y = (a, q) => t + k1 * a * q; // leicht verworfen
    const x0 = cx - hw, x1 = cx + hw, z0 = cz - hd, z1 = cz + hd, Q = (P, nx, ny, nz, cc) => quad(P, nx, ny, nz, cc, L, cx, cz, u0, v0);
    Q([[x0 + F, y(-1, 1), z1 - F], [x1 - F, y(1, 1), z1 - F], [x1 - F, y(1, -1), z0 + F], [x0 + F, y(-1, -1), z0 + F]], 0, 1, 0, c); const r = Math.SQRT1_2, u = -0.045;
    Q([[x0, t - F, z1], [x1, t - F, z1], [x1 - F, y(1, 1), z1 - F], [x0 + F, y(-1, 1), z1 - F]], 0, r, r, c); Q([[x1, t - F, z0], [x0, t - F, z0], [x0 + F, y(-1, -1), z0 + F], [x1 - F, y(1, -1), z0 + F]], 0, r, -r, c); Q([[x1, t - F, z1], [x1, t - F, z0], [x1 - F, y(1, -1), z0 + F], [x1 - F, y(1, 1), z1 - F]], r, r, 0, c); Q([[x0, t - F, z0], [x0, t - F, z1], [x0 + F, y(-1, 1), z1 - F], [x0 + F, y(-1, -1), z0 + F]], -r, r, 0, c);
    Q([[x0, u, z1], [x1, u, z1], [x1, t - F, z1], [x0, t - F, z1]], 0, 0, 1, D); Q([[x1, u, z0], [x0, u, z0], [x0, t - F, z0], [x1, t - F, z0]], 0, 0, -1, D); Q([[x1, u, z1], [x1, u, z0], [x1, t - F, z0], [x1, t - F, z1]], 1, 0, 0, D); Q([[x0, u, z0], [x0, u, z1], [x0, t - F, z1], [x0, t - F, z0]], -1, 0, 0, D); x += L;
  } }
  quad([[-X, -0.03, Z], [X, -0.03, Z], [X, -0.03, -Z], [-X, -0.03, -Z]], 0, 1, 0, [0.012, 0.010, 0.008], 99, 0, 0, 0, 0); // Dunkel unter den Fugen
  const g = new THREE.BufferGeometry(); for (const [a, q, c] of [['position', pos, 3], ['normal', nor, 3], ['uv', tu, 2], ['color', col, 3], ['ort', ort, 4]]) g.setAttribute(a, new THREE.Float32BufferAttribute(q, c)); g.computeBoundingSphere(); return g;
}
// Gestampfter Hof: Lehm mit Trittspuren, Strohresten, Karrenspur vom Tor und feuchtem Rand an den Mauern
function hofMaterial(mitte) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), T = hofTex(), xz = positionWorld.xz, u1 = xz.div(1.35), t = texture(T, u1), q = xz.sub(vec2(mitte.x, mitte.z)), hx = texture(T, u1.add(dFdx(u1))).a.sub(t.a), hy = texture(T, u1.add(dFdy(u1))).a.sub(t.a);
  m.colorNode = Fn(() => {
    const n1 = rauschen(xz, 0.061).toVar(), n2 = rauschen(xz.add(5.3), 0.23).toVar(), n3 = rauschen(xz.add(1.9), 0.97).toVar(), l = t.g.mul(2).toVar(), c = mix(v3(lin('#5b4a37')), v3(lin('#7f6c50')), smoothstep(0.34, 0.66, n1.r.mul(0.55).add(n2.r.mul(0.45)))).mul(mix(vec3(1), t.rgb.mul(2), 0.85)).toVar();
    const boden = max(abs(q.x).sub(7), abs(q.y).sub(5)), tritt = smoothstep(3.2, 0.2, boden.add(n1.g.sub(0.5).mul(2.4))); c.mulAssign(mix(vec3(1), vec3(0.76, 0.735, 0.70), tritt)); // rings um die Dielen dunkel getreten
    const bahn = abs(q.x.sub(sin(q.y.mul(0.16)).mul(2.6)).add(n2.r.sub(0.5).mul(0.5))), spur = smoothstep(0.19, 0.09, abs(bahn.sub(0.62))).mul(smoothstep(5.6, 7.2, q.y)); c.mulAssign(spur.mul(n3.r).mul(-0.62).add(1));
    const halm = smoothstep(0.66, 0.74, texture(noiseTex, vec2(xz.x.mul(2.9).add(xz.y.mul(0.7)), xz.y.mul(0.55).sub(xz.x.mul(0.3)))).g).mul(smoothstep(0.50, 0.68, n1.g.mul(0.6).add(n2.g.mul(0.4)))); c.assign(mix(c, v3(lin('#9c8a58')), halm.mul(0.62)));
    const wand = max(abs(q.x), abs(q.y.add(3))), feucht = smoothstep(14.2, 17.2, wand.add(n1.r.sub(0.5).mul(3))); c.assign(mix(c, mix(v3(lin('#4f4334')), v3(lin('#555a33')), smoothstep(0.42, 0.62, n2.g)).mul(l.mul(0.55).add(0.42)), feucht.mul(0.85))); return c;
  })();
  m.normalNode = bumpFrom(hx, hy, float(0.02)); m.roughnessNode = float(0.95); m.receivedShadowNode = shadowWithClouds; return m;
}
// Mauerstein und Stroh aus der Naehe. Die Bautexturen des Spiels sind fuer die Spielkamera gemacht und zeigen hier ihre Bildpunkte. RGB = Faktor um 0,5, A = Hoehe
const TEX = {}, kachel = (n, f) => { if (TEX[n]) return TEX[n]; const N = 256, d = new Uint8Array(N * N * 4); let o = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [l, w, h] = f(x / N, y / N); for (const v of [l * (1 + w), l, l * (1 - w), h * 2]) d[o++] = mx(0, mn(255, v * 127.5)); } const t = TEX[n] = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
// Festgetretene Erde: sanfte Mulden, Sandkorn, flach eingetretene Kiesel in drei Groessen
const hofTex = () => kachel('hof', (u, v) => {
  const a = fbm(u * 4, v * 4, 4, 17, 4) - 0.5, f = vnoise(u * 48, v * 48, 8, 48) - 0.5, g = vnoise(u * 110, v * 110, 3, 110) - 0.5; let l = 0.98 + 0.34 * a + 0.13 * f + 0.15 * g, w = 0.02 + 0.10 * a, h = 0.40 + 0.34 * a + 0.05 * f + 0.05 * g;
  for (const [n, viel, id] of [[9, 0.20, 3], [19, 0.24, 8], [37, 0.26, 15]]) { const i = floor(u * n), j = floor(v * n), z = hash2(i, j, id); if (z > viel) continue; const r = 0.16 + 0.20 * hash2(i, j, id + 1), x = u * n - i - 0.38 - 0.24 * hash2(i, j, id + 2), y = v * n - j - 0.38 - 0.24 * hash2(i, j, id + 3), d = hypot(x, y * (1 + 0.5 * hash2(i, j, id + 4))) / r; if (d < 1) { const k = Math.sqrt(1 - d * d), t = 0.72 + 0.62 * hash2(i, j, id + 5); l += (t - l) * mn(1, k * 2.2); w *= 0.4; h += 1.6 * k * r / n * 1.5; } else if (d < 1.35) l *= 0.90; }
  return [l, w, mx(0, mn(0.99, h))];
});
const steinTex = () => kachel('stein', (u, v) => { const a = fbm(u * 6, v * 6, 4, 13, 6) - 0.5, b = vnoise(u * 72, v * 72, 5, 72) - 0.5, c = fbm(u * 22, v * 22, 2, 29, 22), loch = mx(0, mn(1, (c - 0.70) * 4.5)); return [0.98 + 0.62 * a + 0.18 * b - 0.16 * loch, 0.05 + 0.16 * a, 0.62 + 0.55 * a + 0.14 * b - 0.18 * loch]; });
const strohTex = () => kachel('stroh', (u, v) => { let best = [0.3, 0.12, 0.05]; for (const [n, s, id] of [[34, 1, 3], [27, -1, 8], [21, 0, 15]]) { const q = u * n + s * S(v * 2 * PI) * 0.8, i = ((floor(q) % n) + n) % n, f = q - floor(q), z = hash2(i, id, 5), hoch = (0.45 + 0.55 * z) * Math.sqrt(mx(0, 1 - (2 * f - 1) ** 2)); if (hoch > best[2]) best = [(0.70 + 0.42 * hash2(i, id, 9)) * (0.62 + 0.42 * hoch) + 0.10 * (vnoise(u * 6, v * 20, 4, 6) - 0.5), 0.10 + 0.06 * z, hoch]; } return best; });
// Farbe aus den Ecken, Korn aus der Textur (kachel: Weltmass einer Wiederholung), dazu Wetter: Regenfahnen und Moos am Fuss und auf den Absaetzen
function nahMaterial(T, [ku, kv], relief, Y = null) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), q = uv().div(vec2(ku, kv)), t = texture(T, q), hx = texture(T, q.add(dFdx(q))).a.sub(t.a), hy = texture(T, q.add(dFdy(q))).a.sub(t.a), ao = attribute('aux', 'vec4').y, p = positionWorld;
  m.colorNode = Fn(() => {
    const c = attribute('color', 'vec3').mul(t.rgb.mul(2)).toVar(); if (Y === null) return c.mul(ao); const f = vec2(p.x.add(p.z.mul(0.8)), p.y), n = rauschen(f, 0.17).toVar(), n2 = rauschen(f.add(4.1), 0.71).toVar(), h = p.y.sub(Y), steil = smoothstep(0.7, 0.3, abs(normalWorldGeometry.y));
    c.mulAssign(n.r.mul(0.44).add(0.78)); c.mulAssign(mix(vec3(1), vec3(0.60, 0.61, 0.62), smoothstep(0.50, 0.66, texture(noiseTex, vec2(f.x.mul(0.62), f.y.mul(0.05))).g).mul(smoothstep(0.5, 2.1, h)).mul(steil).mul(0.75)));
    const moos = max(smoothstep(0.85, 0.0, h.add(n2.g.sub(0.5).mul(1.5))), float(1).sub(steil).mul(smoothstep(1.9, 1.5, h))).mul(smoothstep(0.40, 0.60, n2.r.mul(0.6).add(n.g.mul(0.4)))); c.assign(mix(c, v3(lin('#5d6338')).mul(t.g.mul(1.5).add(0.2)), moos.mul(0.62)));
    return c.mul(mix(float(1), ao, 0.7));
  })();
  m.aoNode = ao; m.normalNode = bumpFrom(hx, hy, float(relief)); m.roughnessNode = float(0.93); m.receivedShadowNode = shadowWithClouds; return m;
}
// Ein behauener Stein mit gebrochenen Kanten. seiten: welche Flaechen man sieht (s vorn, n hinten, e, w, t, b); o: { b Fase, j Unregelmaessigkeit }. Die Normalen neigen sich zum Rand, so wirkt jede Flaeche leicht bauchig
const FLAECHE = { s: [2, 1], n: [2, -1], e: [0, 1], w: [0, -1], t: [1, 1], b: [1, -1] };
function stein(m, x0, x1, y0, y1, z0, z1, c, seiten, { b = 0.018, j = 0.012 } = {}) {
  const L = [[x0, x1], [y0, y1], [z0, z1]], E = {}, u0 = m.rnd() * 7, v0 = m.rnd() * 7, da = new Set(), key = s => s.join(), ecke = s => (E[key(s)] ||= L.map((l, a) => l[s[a] > 0 ? 1 : 0] + (m.rnd() - 0.5) * 2 * j));
  const punkt = (s, a, bild = a) => { const p = ecke(s), n = [0, 0, 0]; const q = p.map((v, i) => (i === a ? v : v - s[i] * b)); for (let i = 0; i < 3; i++) n[i] = i === a ? s[i] : s[i] * 0.30; return { p: V(...q), n: V(...n).normalize(), t: bild === 0 ? [q[2] + u0, q[1] + v0] : bild === 1 ? [q[0] + u0, q[2] + v0] : [q[0] + u0, q[1] + v0] }; };
  const drei = (A, B, D) => { const n = B.p.clone().sub(A.p).cross(D.p.clone().sub(A.p)); if (n.dot(A.n) + n.dot(B.n) + n.dot(D.n) < 0) [B, D] = [D, B]; m.tri(A.p, B.p, D.p, A.t, B.t, D.t, { c }, A.n, B.n, D.n); }, vier = (A, B, D, F) => { drei(A, B, D); drei(A, D, F); };
  for (const k of seiten) {
    const [a, g] = FLAECHE[k], [i, l] = [0, 1, 2].filter(q => q !== a), P = (si, sl) => { const s = [0, 0, 0]; s[a] = g; s[i] = si; s[l] = sl; return s; }; vier(punkt(P(-1, -1), a), punkt(P(1, -1), a), punkt(P(1, 1), a), punkt(P(-1, 1), a));
    for (const [t, o] of [[i, l], [l, i]]) for (const r of [-1, 1]) { const s = [0, 0, 0]; s[a] = g; s[t] = r; const id = key(s); if (da.has(id)) continue; da.add(id); const A = [...s], B = [...s]; A[o] = -1; B[o] = 1; vier(punkt(A, a), punkt(B, a), punkt(B, t, a), punkt(A, t, a)); } // Fase zur Nachbarflaeche, auch wenn diese in der Fuge steckt
  }
  const hat = (a, g) => seiten.includes(Object.keys(FLAECHE).find(k => FLAECHE[k][0] === a && FLAECHE[k][1] === g)); for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) if (hat(0, x) || hat(1, y) || hat(2, z)) drei(punkt([x, y, z], 0, 2), punkt([x, y, z], 1, 2), punkt([x, y, z], 2));
}
// Splitter, Spaene und Strohhalme: ein Netz aus flachen Vierecken
function streu(m, mitte, pf) {
  m.groundAO = false; m.seed = 411; const farben = ['#b39a6b', '#94805f', '#a8935a', '#c0aa7c', '#7b6044'].map(h => lin(h)), leg = (x, z, l, b, y, c, lay) => { const a = m.rnd() * 6.283, h = 0.004 + m.rnd() * 0.008; m.at(x, y + h, z, a, q => q.tri3(V(-l / 2, 0, -b / 2), V(-l / 2, m.rnd() * 0.01, b / 2), V(l / 2, 0.004, 0), { c, lay }).tri3(V(-l / 2, 0, b / 2), V(l / 2, 0.003, b * 0.3), V(l / 2, 0.004, 0), { c, lay })); };
  for (let i = 0; i < 230; i++) { const a = m.rnd() * 6.283, r = 0.16 + 1.9 * m.rnd() ** 1.7; leg(pf[0] + C(a) * r, pf[1] + S(a) * r, 0.03 + m.rnd() * 0.10, 0.006 + m.rnd() * 0.014, 0.018, farben[floor(m.rnd() * 5)], LAY.PLAIN); }
  for (let i = 0; i < 150; i++) leg(mitte.x + (m.rnd() - 0.5) * 14, mitte.z + (m.rnd() - 0.5) * 10, 0.05 + m.rnd() * 0.12, 0.004 + m.rnd() * 0.006, 0.018, farben[floor(m.rnd() * 4)], LAY.PLAIN);
  for (let i = 0; i < 260; i++) { const x = 27.5 + m.rnd() * 29, z = m.rnd() < 0.6 ? 38.2 + m.rnd() ** 1.6 * 1.7 : 50.3 + m.rnd() * 3; leg(x, z, 0.07 + m.rnd() * 0.16, 0.006 + m.rnd() * 0.008, 0.012, farben[1 + floor(m.rnd() * 2)], LAY.PLAIN); }
}

// ---------- Kleine Bauteile ----------
const stamm = (m, x, y, z, r0, r1, h, o, n = 9) => m.cyl(x, y, z, r0, r1, h, n, o);
function bank(m, x, z, l, ry = 0, o = HELL) { m.at(x, 0, z, ry, q => { q.box(0, 0.24, 0, l, 0.035, 0.17, { ...k(o, 1.05), skip: '' }); for (const s of [-1, 1]) for (const e of [-1, 1]) q.beam(s * (l / 2 - 0.14) + s * 0.03, 0, e * 0.075, s * (l / 2 - 0.14), 0.25, e * 0.045, 0.04, k(o, 0.8)); }); }
function garbe(m, x, y, z, ry, r = 0.24, l = 0.95, steh = false) { // Strohbuendel, zweimal gebunden, die Halme fransen aus
  m.at(x, y, z, ry, q => { if (!steh) { q.move(-l / 2, r * 0.92, 0); q.rotZ(-PI / 2); } q.cyl(0, 0, 0, r * 1.02, r * 0.88, l * 0.3, 9, { ...STROHALT, bottom: true }); q.cyl(0, l * 0.3, 0, r * 0.88, r * 0.86, l * 0.35, 9, { ...STROH, skip: 't' }); q.cyl(0, l * 0.65, 0, r * 0.86, r * 1.10, l * 0.35, 9, STROH); for (const h of [0.3, 0.66]) q.cyl(0, l * h - 0.015, 0, r * 0.92, r * 0.92, 0.032, 9, { ...SEIL, skip: 't' });
    for (let i = 0; i < 16; i++) { const a = m.rnd() * 6.283, e = r * (0.5 + 0.55 * m.rnd()), o = i % 2; q.beam(C(a) * e * 0.9, o ? l * 0.93 : l * 0.05, S(a) * e * 0.9, C(a) * e * 1.18, o ? l * (1.02 + 0.09 * m.rnd()) : -l * 0.07, S(a) * e * 1.18, 0.012, { ...STROH, open: true }); } });
}
function rundschild(m, x, y, z, r, o, buckel = true) { m.push(); m.move(x, y, z); m.rotX(PI / 2); m.cyl(0, 0, 0, r, r * 0.97, 0.028, 16, o); m.cyl(0, 0.004, 0, r * 1.03, r * 1.03, 0.022, 16, { ...LEDER, skip: 't' }); if (buckel) m.cyl(0, 0.026, 0, r * 0.27, r * 0.10, r * 0.2, 10, STAHL); m.pop(); }
function dreieckschild(m, x, y, z, w, h, o) { // Reiterschild, gewoelbt: oben gerade, unten spitz
  const N = 6, R = [[0, 1], [0.34, 1], [0.62, 0.84], [0.84, 0.48], [1, 0.02]]; m.push(); m.move(x, y, z); for (let j = 0; j < 4; j++) for (let i = 0; i < N; i++) { const p = (a, b) => { const e = (a / N - 0.5) * R[b][1] * w; return V(e, -R[b][0] * h, 0.05 - 0.55 * e * e / w); }; m.quad(p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j), { ...o, fixUV: true }); } m.beam(-w / 2, 0.005, -0.03, w / 2, 0.005, -0.03, 0.02, LEDER); m.pop();
}
function schwert(m, x0, y0, z0, x1, y1, z1, o = BLASS) { const d = V(x1 - x0, y1 - y0, z1 - z0), l = d.length(), n = d.clone().divideScalar(l), P = f => [x0 + d.x * f, y0 + d.y * f, z0 + d.z * f], g = P(0.16), r = V(n.y, -n.x, 0); if (r.lengthSq() < 0.01) r.set(1, 0, 0); r.normalize(); m.beam(...P(0), ...g, 0.022, LEDER); m.beam(...g, ...P(1), 0.014, { ...o, tw: 0.036 }); m.beam(g[0] - r.x * 0.085, g[1] - r.y * 0.085, g[2], g[0] + r.x * 0.085, g[1] + r.y * 0.085, g[2], 0.022, o); } // Holzschwert
function handschuh(m, x, y, z, ry) { m.at(x, y, z, ry, q => { q.box(0, -0.10, 0.045, 0.075, 0.115, 0.022, { ...LEDER, skip: '', taper: -0.008 }); q.box(0, 0.012, 0, 0.07, 0.018, 0.10, { ...LEDER, skip: '' }); for (let i = 0; i < 4; i++) q.box(-0.027 + i * 0.018, -0.165 + (i === 0 || i === 3 ? 0.012 : 0), 0.046, 0.0155, 0.068, 0.018, { ...k(LEDER, 0.86), skip: '' }); q.beam(0.036, -0.03, 0.046, 0.066, -0.085, 0.052, 0.018, LEDER); }); }
function tuch(m, x, y, z, w, h, o, ry = 0, tief = 0.05) { // ueber einen Balken geworfen: vorn lang, hinten kurz, mit Falten
  m.at(x, y, z, ry, q => { const N = 7, f = (i, s) => s * (0.045 + tief * 0.35 * (1 + S(i * 2.1 + s))); for (const [s, L] of [[1, h], [-1, h * 0.55]]) for (let i = 0; i < N; i++) { const a = -w / 2 + w * i / N, b = a + w / N, u = L * (0.96 + 0.06 * S(i * 1.7)), v = L * (0.96 + 0.06 * S(i * 1.7 + 1.7)), za = f(i, s), zb = f(i + 1, s), g = k(o, 0.86 + 0.2 * (i % 2)); const A = V(a, -u, za), B = V(b, -v, zb), D = V(b, 0.045, s * 0.035), E = V(a, 0.045, s * 0.035); if (s > 0) q.quad(A, B, D, E, g); else q.quad(B, A, E, D, g); } q.box(0, 0.035, 0, w, 0.014, 0.075, o); });
}
function gestell(m, x, z, l, ry, was) { // Waffenstaender: zwei Boecke, zwei Leisten, darin lehnen Uebungswaffen
  m.at(x, 0, z, ry, q => { for (const s of [-1, 1]) { q.beam(s * l / 2, 0, 0.17, s * l / 2, 0.88, -0.03, 0.055, EICHE); q.beam(s * l / 2, 0, -0.20, s * l / 2, 0.86, -0.02, 0.05, EICHE); } q.beam(-l / 2 - 0.05, 0.80, 0.0, l / 2 + 0.05, 0.80, 0.0, 0.05, HELL); q.beam(-l / 2 - 0.05, 0.13, 0.13, l / 2 + 0.05, 0.13, 0.13, 0.05, HELL);
    const n = was.length; was.forEach((w, i) => { const a = -l / 2 + l * (i + 0.5) / n, j = (q.rnd() - 0.5) * 0.07; if (w === 's') schwert(q, a + j * 0.4, 1.06, 0.0, a + j, 0.16, 0.18, i % 3 ? BLASS : GRAU); else if (w === 'l' || w === 'p') { const h = w === 'l' ? 1.72 : 1.45; q.beam(a, 0.02, 0.20, a + j, h, -0.12, 0.024, i % 2 ? HOLZ : BLASS); if (w === 'l') { q.push(); q.move(a + j, h - 0.02, -0.12); q.rotX(-0.18); q.cone(0, 0, 0, 0.022, 0.15, 5, STAHL); q.pop(); } else q.blob(a + j, h, -0.12, 0.035, { ...LEINEN, nu: 6, nv: 4, noise: 0.08 }); } else if (w === 'k') { q.beam(a, 0.06, 0.18, a + j, 0.98, -0.01, 0.034, HOLZ); q.cyl(a + j, 0.90, -0.01, 0.036, 0.05, 0.13, 7, k(EICHE, 1.1)); } }); });
}

// ---------- Uebungsgeraet ----------
function pfahl(m) {
  m.seed = 21; for (const a of [0.4, 0.4 + PI / 2]) m.at(0, 0, 0, a, q => q.beam(-0.42, 0.035, 0, 0.42, 0.035, 0, 0.075, k(EICHE, 0.95))); for (let i = 0; i < 4; i++) { const a = 0.4 + i * PI / 2; m.beam(C(a) * 0.36, 0.06, -S(a) * 0.36, C(a) * 0.05, 0.36, -S(a) * 0.05, 0.045, EICHE); }
  stamm(m, 0, 0.03, 0, 0.082, 0.070, 1.0, k(HOLZ, 0.86), 11); for (let i = 0; i < 15; i++) { const a = PI + (m.rnd() - 0.5) * 2.4, y = 0.30 + m.rnd() * 0.62, r = 0.074; m.push(); m.move(C(a) * r, y, S(a) * r); m.rotY(-a); m.rotZ((m.rnd() - 0.5) * 0.9); m.box(0, 0, 0, 0.012, 0.013 + m.rnd() * 0.014, 0.05 + m.rnd() * 0.05, { ...k(BLASS, 1.12), skip: '' }); m.pop(); } // Kerben, die Seite zum Fechter hin ist zerhauen
  for (const y of SCHNUR) for (const q of [0, 1]) for (let i = 0; i < 14; i++) { const P = a => [C(a) * 0.114, y + q * 0.015 + 0.004 * S(a + y * 9), S(a) * 0.114], a = i / 14 * 2 * PI; m.beam(...P(a), ...P(a + 2 * PI / 14), 0.017, { ...k(SEIL, i % 2 ? 0.80 : 0.92), open: true }); } m.beam(0.07, 0.56, 0.095, 0.09, 0.45, 0.122, 0.013, k(SEIL, 0.8)); // je zwei Windungen, ein loses Ende
  m.cyl(0, 0.79, 0, 0.082, 0.074, 0.05, 10, k(LEDER, 1.05)); m.push(); m.move(0.006, 0.955, 0); m.rotZ(-0.10); m.blob(0, 0, 0, 0.098, { ...k(LEINEN, 0.82), sq: 1.22, noise: 0.05, nu: 12, nv: 8 }); m.cyl(0, -0.125, 0, 0.076, 0.070, 0.022, 10, k(SEIL, 0.75)); m.box(-0.088, -0.03, 0.01, 0.018, 0.075, 0.06, { ...k(LEINEN, 0.6), skip: '' }); for (const s of [-1, 1]) m.beam(-0.093, 0.045, s * 0.052, -0.098, -0.005, s * 0.012, 0.008, RUSS); m.pop(); // Sackkopf mit Flicken
}
// Der Strohwickel des Pfahls: dreimal geschnuert, dazwischen bauchig, oben und unten stehen die Halme ab
const SCHNUR = [0.435, 0.55, 0.668];
function wickel(m) {
  m.seed = 22; m.groundAO = false; const gelb = f => ({ c: lin('#b59c62').map(v => v * f) }), P = [[0.352, 0.128], [0.385, 0.120], [0.412, 0.113], [0.442, 0.104], [0.470, 0.117], [0.500, 0.121], [0.530, 0.115], [0.557, 0.105], [0.585, 0.118], [0.615, 0.121], [0.648, 0.114], [0.675, 0.104], [0.702, 0.114], [0.735, 0.116], [0.775, 0.104]];
  for (let i = 1; i < P.length; i++) m.cyl(0, P[i - 1][0], 0, P[i - 1][1], P[i][1], P[i][0] - P[i - 1][0], 18, { ...gelb(1), ao: p => 0.55 + 0.45 * mn(1, mx(0, (hypot(p.x, p.z) - 0.100) / 0.018)), skip: i < P.length - 1 ? 't' : '' });
  const halm = (a, y, r, l, hoch, aus) => { const q = a + (m.rnd() - 0.5) * 0.35; m.beam(C(a) * r, y, S(a) * r, C(q) * (r + aus), y + hoch * l, S(q) * (r + aus), 0.0052, { ...gelb(0.86 + m.rnd() * 0.5), lay: 0, open: true }); };
  for (let i = 0; i < 64; i++) { const a = m.rnd() * 6.283; if (i % 2) halm(a, 0.375, 0.119, 0.045 + m.rnd() * 0.06, -1, 0.012 + m.rnd() * 0.035); else halm(a, 0.755, 0.105, 0.035 + m.rnd() * 0.05, 1, 0.012 + m.rnd() * 0.03); } for (let i = 0; i < 26; i++) halm(m.rnd() * 6.283, SCHNUR[i % 3] + (m.rnd() - 0.5) * 0.05, 0.111, 0.03 + m.rnd() * 0.06, m.rnd() < 0.5 ? -1 : 1, 0.012 + m.rnd() * 0.028);
}
function scheibe(m) {
  m.seed = 9; for (const s of [-1, 1]) m.beam(0.14, 0, s * 0.44, 0.03, 1.42, s * 0.10, 0.06, HELL); m.beam(0.62, 0, 0.02, 0.06, 1.34, 0, 0.055, EICHE); m.beam(0.09, 0.42, -0.34, 0.09, 0.42, 0.34, 0.05, HELL);
  m.push(); m.move(-0.02, 0.80, 0); m.rotZ(PI / 2 + 0.09); for (let i = 0; i < 4; i++) m.cyl(0, i * 0.034, 0, 0.455 - (i === 0 || i === 3 ? 0.022 : 0), 0.455 - (i === 0 ? 0 : i === 3 ? 0.03 : 0.006), 0.034, 20, { ...k(i % 2 ? STROH : STROHALT, 1), bottom: !i }); [[0.40, '#b8ad92'], [0.30, '#6e6455'], [0.20, '#b8ad92'], [0.105, '#8e3b2c']].forEach(([r, c], i) => m.cyl(0, 0.136, 0, r, r, 0.004 + i * 0.0025, 20, T(c, LAY.CLOTH)));
  for (let i = 0; i < 26; i++) { const a = m.rnd() * 6.283, r = 0.36 * m.rnd() ** 0.8; m.cyl(C(a) * r, 0.146, S(a) * r, 0.009, 0.009, 0.002, 5, T('#2b2724', LAY.PLAIN)); } m.pop(); // Einschussloecher
  for (const [y, z, a, b] of [[0.86, 0.09, 0.05, -0.03], [0.71, -0.16, -0.06, 0.07], [0.95, -0.05, 0.02, 0.05]]) { m.beam(-0.14, y, z, -0.60, y + a, z + b, 0.011, BLASS); for (const s of [0, 1]) m.beam(-0.52, y + a * 0.8, z + b * 0.8, -0.61, y + a, z + b, 0.003, { ...k(LEINEN, 1.05), tw: s ? 0.045 : 0.003, ...(s ? null : { tw: 0.003, t: 0.045 }) }); }
}
const HOCH = 2.25;
// Ein stehen gebliebenes Stueck der alten Ringmauer: zwei Schalen aus Bruchstein in Lagen, die Enden ausgebrochen, oben Platten und Zinnen. Hier zaehlt jeder Stein, weil die Kamera beim Klettern dicht davor steht
const STEINE = ['#8f8675', '#9a917f', '#857b69', '#a0967f', '#7f7565', '#978a72'].map(h => lin(h)), MOERTEL = lin('#6f6552').map(v => v * 0.62), WAND = { x0: -2.35, x1: 1.65, z0: -0.85, z1: -0.05 }, LEITERN = [0, -1.3];
function mauer(m) {
  m.seed = 33; const { x0, x1, z0, z1 } = WAND, H = HOCH - 0.09, zm = (z0 + z1) / 2, farbe = (f = 1) => { const c = STEINE[floor(m.rnd() * 6)], k = f * (0.80 + m.rnd() * 0.34); return c.map(v => v * k); }, R = [], F = 0.0075;
  for (let y = 0; y < H - 0.01;) { let h = y < 0.3 ? 0.17 + m.rnd() * 0.04 : 0.115 + m.rnd() * 0.075; if (H - y - h < 0.11) h = H - y; const f = 0.52 * (1 - y / H) ** 1.5; R.push({ y, h, a: x0 - f - m.rnd() * 0.16, b: x1 + f + m.rnd() * 0.16, vor: y < 0.3 ? 0.055 : 0 }); y += h; }
  R.forEach((r, i) => {
    const o = R[i + 1] || { a: x0, b: x1 }, y0 = r.y + F, y1 = r.y + r.h - F; stein(m, r.a + 0.05, r.b - 0.05, r.y - 0.01, r.y + r.h + 0.004, z0 + 0.03 - r.vor, z1 - 0.03 + r.vor, MOERTEL, 'snewt', { b: 0.004, j: 0 });
    for (const s of [1, -1]) for (let x = r.a; x < r.b - 0.01;) { let w = 0.15 + m.rnd() ** 1.4 * 0.30 + (r.y < 0.3 ? 0.08 : 0); if (r.b - x - w < 0.15) w = r.b - x; const e = x + w, d = r.vor + (m.rnd() - 0.4) * 0.018; stein(m, x + F, e - F, y0, y1, s > 0 ? zm + F : z0 - d, s > 0 ? z1 + d : zm - F, farbe(), (s > 0 ? 's' : 'n') + (x <= r.a ? 'w' : '') + (e >= r.b - 0.01 ? 'e' : '') + (x < o.a || e > o.b ? 't' : '')); x = e; }
  });
  for (let x = x0 - 0.06; x < x1 + 0.05;) { let w = 0.34 + m.rnd() * 0.22; if (x1 + 0.06 - x - w < 0.3) w = x1 + 0.06 - x; stein(m, x + 0.004, x + w - 0.004, H, HOCH, z0 - 0.05, z1 + 0.05, farbe(1.06), 'snewt', { b: 0.012, j: 0.004 }); x += w; } // Laufplatten
  for (const [x, w, h] of [[-2.0, 0.60, 0.64], [-1.22, 0.46, 0.46], [-0.50, 0.44, 0.62], [0.72, 0.52, 0.60], [1.36, 0.50, 0.38]]) { // Zinnen
    const n = round(h / 0.155), l = h / n; for (let i = 0; i < n; i++) { const t = i % 2 ? 0.5 : 0.36 + m.rnd() * 0.3, K = w > 0.5 && i % 2 ? [0, 0.34, 0.68, 1] : [0, t, 1]; for (let q = 1; q < K.length; q++) stein(m, x - w / 2 + w * K[q - 1] + 0.004, x - w / 2 + w * K[q] - 0.004, HOCH + l * i + 0.004, HOCH + l * (i + 1) - 0.004, z0 - 0.02, z0 + 0.25, farbe(1.04), 'snewt', { b: 0.014, j: 0.006 }); }
    stein(m, x - w / 2 + 0.02, x + w / 2 - 0.02, HOCH, HOCH + h, z0, z0 + 0.23, MOERTEL, 'snew', { b: 0.004, j: 0 }); stein(m, x - w / 2 - 0.035, x + w / 2 + 0.035, HOCH + h, HOCH + h + 0.06, z0 - 0.055, z0 + 0.285, farbe(1.08), 'snewtb', { b: 0.014, j: 0.005 });
  }
  for (let i = 0; i < 13; i++) { const s = i % 2 ? x1 : x0, g = 0.07 + m.rnd() * 0.08; m.push(); m.move(s + (i % 2 ? 1 : -1) * (0.62 + m.rnd() * 0.42), -0.02, z0 + m.rnd() * 1.1); m.rotY(m.rnd() * 6); m.rotZ((m.rnd() - 0.5) * 0.5); stein(m, -g, g, 0, g * 1.25, -g * 0.8, g * 0.8, farbe(0.95), 'snewt', { b: 0.022, j: 0.022 }); m.pop(); } // was herausgefallen ist
}
function leitern(m) { m.seed = 34; for (const x of LEITERN) { for (const s of [-1, 1]) m.beam(x + s * 0.175, 0, 0.36, x + s * 0.16, HOCH + 0.38, 0.015, 0.05, HELL); for (let i = 0; i < 9; i++) { const t = (i + 0.6) / 9.4; m.beam(x - 0.19, t * (HOCH + 0.3), 0.36 - 0.34 * t, x + 0.19, t * (HOCH + 0.3) + 0.004 * (i % 3), 0.36 - 0.34 * t, 0.033, k(i === (x ? 6 : 3) ? BLASS : HOLZ, 1)); for (const s of [-1, 1]) if (i % 3 === 1) m.box(x + s * 0.17, t * (HOCH + 0.3) - 0.03, 0.36 - 0.34 * t, 0.062, 0.06, 0.066, { ...k(SEIL, 0.8), skip: '' }); } } }
function grube(m) {
  m.seed = 5; for (let i = 0; i < 12; i++) { const a = (i + 0.3 * m.rnd()) / 12 * 2 * PI, r = 0.57 + 0.06 * m.rnd(); m.blob(C(a) * r, 0.03, S(a) * r, 0.11 + 0.045 * m.rnd(), { ...k(FELS, 0.62 + 0.3 * m.rnd()), sq: 0.72, nu: 6, nv: 4, flat: true, noise: 0.22 }); }
  m.cyl(0, 0, 0, 0.56, 0.50, 0.022, 14, { ...k(T('#3a3431', LAY.SOIL), 0.8) }); m.blob(0, 0.0, 0, 0.33, { ...k(T('#8a847b', LAY.SOIL), 0.8), sq: 0.18, half: true, nu: 9, nv: 3 }); for (const [a, l, h] of [[0.3, 0.46, 0.13], [1.5, 0.42, 0.10], [2.6, 0.50, 0.15], [4.1, 0.38, 0.08], [5.2, 0.44, 0.12]]) m.beam(C(a) * l, 0.035, S(a) * l, -C(a) * 0.09, h, -S(a) * 0.09, 0.06, RUSS); for (let i = 0; i < 12; i++) { const a = m.rnd() * 6.283, r = 0.24 * m.rnd(); m.box(C(a) * r, 0.045, S(a) * r, 0.05, 0.03, 0.05, { c: lin('#d2481a').map(v => v * (0.25 + 0.5 * m.rnd())), lay: LAY.EMBER, noAO: true }); }
}

// Werkplatz des Ruestmeisters: auf zwei Boecken der Wurfarm einer kleinen Blide. Er steht am Kopfende (x = 0, Blick nach +x) und stemmt dort die Schulter an, die Balkenmitte liegt auf Hoehe seines Eisens
function werkbank(m) {
  m.seed = 12; const Y = 0.335; for (const x of [0.86, 1.72]) { for (const s of [-1, 1]) { m.beam(x - 0.12, 0, s * 0.21, x - 0.02, Y - 0.05, s * 0.07, 0.05, EICHE); m.beam(x + 0.12, 0, s * 0.21, x + 0.02, Y - 0.05, s * 0.07, 0.05, EICHE); m.beam(x - 0.09, 0.10, s * 0.18, x + 0.09, 0.10, s * 0.18, 0.03, HELL); } m.beam(x, Y - 0.035, -0.23, x, Y - 0.035, 0.23, 0.07, HELL); }
  m.box(1.38, Y, 0, 1.50, 0.15, 0.15, { ...k(BLASS, 1.02), skip: '' }); m.box(0.52, Y + 0.035, 0, 0.25, 0.08, 0.15, { ...k(BLASS, 1.12), skip: '' }); for (const x of [1.02, 1.12, 1.90]) m.box(x, Y - 0.006, 0, 0.045, 0.162, 0.162, { ...EISEN, skip: '' }); m.cyl(1.52, Y + 0.10, 0, 0.034, 0.034, 0.056, 10, EISEN); m.box(2.16, Y + 0.02, 0, 0.09, 0.11, 0.11, { ...k(BLASS, 0.9), skip: '' }); // Schulter, Baender, Achsloch, Zapfen
  m.at(1.36, 0, -0.46, 0.06, q => { q.push(); q.rotX(-0.22); q.wheel(0, 0.30, 0, 0.30, { c: lin('#6a5844') }); q.pop(); }); m.at(0.98, 0, 0.44, 0.5, q => { q.box(0, 0, 0, 0.34, 0.025, 0.17, { ...BRETT, skip: '' }); for (const s of [-1, 1]) { q.box(0, 0, s * 0.085, 0.34, 0.09, 0.02, HELL); q.box(s * 0.16, 0, 0, 0.02, 0.17, 0.17, HELL); } q.beam(-0.16, 0.155, 0, 0.16, 0.155, 0, 0.024, HOLZ); q.beam(-0.10, 0.05, 0.02, 0.13, 0.10, -0.02, 0.022, EISEN); q.beam(-0.06, 0.05, -0.04, 0.05, 0.12, 0.03, 0.02, BLASS); }); // Rad, Werkzeugkasten
  m.groundAO = false; for (let i = 0; i < 90; i++) { const a = m.rnd() * 6.283, r = 0.10 + 0.55 * m.rnd() ** 1.5; m.at(0.62 + C(a) * r, 0.004 + 0.006 * m.rnd(), S(a) * r * 0.8, a * 3, q => q.tri3(V(-0.03 - 0.03 * m.rnd(), 0, -0.010), V(-0.03, 0.012 * m.rnd(), 0.012), V(0.03, 0.008, 0), { c: lin(i % 3 ? '#c0aa7c' : '#b39a6b'), lay: LAY.PLAIN })); } // Spaene
}
// Einstich des Stollengraebers am ausgebrochenen Ende der Uebungsmauer: Grube vor seinen Fuessen, dahinter Aushub, daneben Stempel und Korb
const AUSHUB = T('#6a5440', LAY.SOIL);
function stollen(m) {
  m.seed = 17; m.groundAO = false; m.cyl(0.42, 0, 0.02, 0.33, 0.29, 0.016, 16, k(T('#2f2620', LAY.SOIL), 0.55)); for (let i = 0; i < 18; i++) { const a = (i + 0.5 * m.rnd()) / 18 * 2 * PI, r = 0.35 + 0.06 * m.rnd(); m.blob(0.42 + C(a) * r, 0.005, 0.02 + S(a) * r * 0.95, 0.075 + 0.045 * m.rnd(), { ...k(AUSHUB, 0.75 + 0.35 * m.rnd()), sq: 0.62, nu: 7, nv: 4, half: true, noise: 0.25 }); }
  m.blob(0.40, -0.02, -0.80, 0.46, { ...AUSHUB, sq: 0.68, half: true, nu: 14, nv: 6, noise: 0.18 }); m.blob(0.05, -0.02, -0.66, 0.27, { ...k(AUSHUB, 1.1), sq: 0.6, half: true, nu: 11, nv: 5, noise: 0.2 }); for (let i = 0; i < 22; i++) { const a = m.rnd() * 6.283, r = 0.35 + 0.35 * m.rnd(); m.blob(0.36 + C(a) * r, 0.005, -0.72 + S(a) * r * 0.75, 0.025 + 0.035 * m.rnd(), { ...k(i % 3 ? AUSHUB : FELS, 0.75 + 0.4 * m.rnd()), sq: 0.7, nu: 6, nv: 4, flat: true, noise: 0.2 }); }
  for (const [z, a, y] of [[0.62, 0.05, 0], [0.74, -0.03, 0], [0.68, 0.02, 0.09]]) m.at(0.95, y, z, a, q => { q.beam(-0.55, 0.05, 0, 0.55, 0.05, 0, 0.095, k(HOLZ, 0.85 + 0.3 * m.rnd())); }); m.at(-0.55, 0, -0.5, 0, q => { q.cyl(0, 0, 0, 0.12, 0.165, 0.22, 11, { ...k(SEIL, 0.72), bottom: true }); q.cyl(0, 0.20, 0, 0.175, 0.175, 0.03, 11, k(SEIL, 0.9)); q.blob(0, 0.19, 0, 0.145, { ...AUSHUB, sq: 0.5, half: true, nu: 9, nv: 4, noise: 0.2 }); });
}

// ---------- Laubengang und Fechthaus ----------
function laube(m) {
  const { x0, x1, vorn: Z, hinten: B } = GANG, X = i => x0 + FB * i, wie = i => hash2(i, 5, 19); m.seed = 71;
  m.box((x0 + x1) / 2, 0, (Z + B) / 2 + 0.22, x1 - x0 + 0.5, GANG.boden, Z - B + 0.5, { ...T('#7a7264', LAY.COBBLE), topO: { us: 1.1 } }); for (let i = 0; i < FELDER; i++) m.box(X(i) + FB / 2, 0, Z + 0.45, FB - 0.02, GANG.boden + 0.012, 0.16, k(QUADER, 0.62 + 0.14 * wie(i))); // Schwelle aus Quadern
  // Rueckwand: Bruchsteinsockel, Lehmputz zwischen Staendern, zwei Tueren. Im Schatten des Dachs, damit davor die Figur steht
  m.box((x0 + x1) / 2, 0, B + 0.02, x1 - x0 + 0.6, 0.55, 0.16, SOCKEL); m.quad(V(x0 - 0.3, 0.5, B + 0.02), V(x1 + 0.3, 0.5, B + 0.02), V(x1 + 0.3, 3.56, B + 0.02), V(x0 - 0.3, 3.56, B + 0.02), k(LEHM, 0.80));
  for (let i = 0; i <= FELDER; i++) m.beam(X(i), 0.5, B + 0.06, X(i) + 0.02, 3.4, B + 0.06, 0.13, EICHE); m.beam(x0, 0.56, B + 0.06, x1, 0.56, B + 0.06, 0.12, EICHE); m.beam(x0, 1.92, B + 0.06, x1, 1.94, B + 0.06, 0.10, EICHE); for (const i of [0, 3, 6, 9]) m.beam(X(i) + 0.1, 0.6, B + 0.055, X(i + 1) - 0.1, 1.86, B + 0.055, 0.09, EICHE);
  for (const x of GANG.tueren) m.at(x, GANG.boden, B + 0.12, 0, q => q.door(0, 0, 0, 0.62, 1.12, { arch: true, c: lin('#5a4a3a'), sc: lin('#8f8777') })); for (const x of [30.9, 33.4, 47.2]) m.window(x, 1.02, B + 0.05, 0.24, 0.32, { fc: lin('#4a3c2f'), glow: false });
  // Staender mit Kopfbaendern auf Steinen, Rahm, Balken
  for (let i = 0; i <= FELDER; i++) { const x = X(i), j = (wie(i) - 0.5) * 0.05; m.box(x, 0, Z, 0.30, 0.17, 0.30, { ...k(QUADER, 0.72), taper: 0.03 }); m.beam(x, 0.15, Z, x + j, 2.14, Z, 0.155, k(HELL, 0.82 + 0.2 * wie(i + 40))); for (const s of [-1, 1]) if (i + s >= 0 && i + s <= FELDER) m.beam(x + j * 0.7 + s * 0.05, 1.56, Z, x + j + s * 0.52, 2.10, Z, 0.085, k(EICHE, 1.05)); m.beam(x, 2.24, Z + 0.12, x, 2.26, B, 0.12, EICHE); }
  for (let i = 0; i < FELDER; i++) m.beam(X(i) - 0.06, 2.20 - 0.012 * (i % 2), Z, X(i + 1) + 0.06, 2.20 - 0.012 * ((i + 1) % 2), Z, 0.17, HELL);
  // Pultdach mit welliger Traufe, darunter Sparren
  const hz = Z + 0.62, by = 3.60, ty = 2.30, N = 26, dx = (x1 - x0 + 0.9) / N, w = i => 0.035 * S(i * 0.7) + 0.022 * S(i * 1.9 + 1), Px = i => x0 - 0.45 + dx * i, mid = (B + hz) / 2; for (let i = 0; i < N; i++) { const a = Px(i), b = Px(i + 1), m0 = (by + ty) / 2 - 0.05 + w(i), m1 = (by + ty) / 2 - 0.05 + w(i + 1), c = k(SCHINDEL, 0.88 + 0.22 * hash2(i, 9, 4)), u0 = a / 1.6;
    m.quad(V(a, ty + w(i), hz), V(b, ty + w(i + 1), hz), V(b, m1, mid), V(a, m0, mid), { ...c, u0 }); m.quad(V(a, m0, mid), V(b, m1, mid), V(b, by, B), V(a, by, B), { ...c, u0, v0: 1.4 }); m.quad(V(b, ty - 0.05 + w(i + 1), hz), V(a, ty - 0.05 + w(i), hz), V(a, by - 0.06, B), V(b, by - 0.06, B), { ...k(BRETT, 0.5), ao: 0.7 }); m.quad(V(a, ty - 0.05 + w(i), hz), V(b, ty - 0.05 + w(i + 1), hz), V(b, ty + w(i + 1), hz), V(a, ty + w(i), hz), k(GRAU, 0.7)); }
  for (const s of [0, 1]) { const x = s ? Px(N) : Px(0), P = [V(x, ty - 0.08, hz), V(x, by - 0.08, B), V(x, by + 0.03, B), V(x, ty + 0.03, hz)]; if (s) m.quad(P[0], P[1], P[2], P[3], k(GRAU, 0.8)); else m.quad(P[1], P[0], P[3], P[2], k(GRAU, 0.8)); } for (let i = 0; i <= 40; i++) { const x = x0 + (x1 - x0) * i / 40; m.beam(x, ty - 0.145, hz - 0.03, x, by - 0.19, B, 0.065, { ...k(EICHE, 0.9), open: true }); }
  // Gelaender: Handlauf blank gegriffen, Knieleiste, was man so darueberhaengt
  for (let i = 0; i < FELDER; i++) { if (OFFEN.has(i)) continue; const a = X(i), b = X(i + 1); m.beam(a, 0.70, Z, b, 0.70 + 0.012 * (i % 3 - 1), Z, 0.075, k(BLASS, 0.86)); m.beam(a, 0.38, Z, b, 0.37, Z, 0.06, HELL); m.beam((a + b) / 2, 0.08, Z, (a + b) / 2 + 0.01, 0.68, Z, 0.06, HELL); }
  for (const i of [1, 9]) m.banner(X(i) + FB / 2, 2.02, Z + 0.08, 0.62, 0.98, {}); // zwei Tuecher in Herrschaftsfarbe, ausserhalb der Bildmitte
  tuch(m, X(5) + 0.62, 0.745, Z, 0.44, 0.36, k(T('#8a7d68', LAY.CLOTH), 0.82)); handschuh(m, X(6) + 0.55, 0.75, Z + 0.005, 0.1); handschuh(m, X(6) + 0.70, 0.75, Z, -0.14); tuch(m, X(2) + 0.7, 0.745, Z, 0.52, 0.42, k(T('#7a3a30', LAY.CLOTH), 0.85)); handschuh(m, X(3) + 1.7, 0.75, Z, 0.2);
  // Drinnen: Baenke, Schilde an der Wand, Gestell, Tonne, Garben
  bank(m, 43.9, B + 0.36, 2.6); bank(m, 40.3, B + 0.36, 1.9); bank(m, 47.4, B + 0.36, 1.5); bank(m, 32.9, B + 0.36, 1.8);
  dreieckschild(m, 34.75, 1.72, B + 0.14, 0.42, 0.62, TUCH); dreieckschild(m, 35.5, 1.70, B + 0.14, 0.42, 0.62, k(LEINEN, 0.8)); rundschild(m, 38.6, 1.40, B + 0.11, 0.17, k(HOLZ, 0.85)); rundschild(m, 39.1, 1.44, B + 0.11, 0.17, k(LEDER, 1.1)); schwert(m, 40.0, 1.78, B + 0.13, 40.9, 1.16, B + 0.14, GRAU); schwert(m, 40.9, 1.78, B + 0.15, 40.0, 1.16, B + 0.16, BLASS); dreieckschild(m, 51.35, 1.72, B + 0.14, 0.42, 0.62, TUCH); dreieckschild(m, 48.6, 1.70, B + 0.14, 0.40, 0.60, k(LEINEN, 0.7)); rundschild(m, 45.3, 1.46, B + 0.11, 0.18, k(HOLZ, 0.7)); rundschild(m, 45.85, 1.40, B + 0.11, 0.17, k(LEDER, 0.95));
  gestell(m, 30.6, B + 0.55, 1.7, 0, 'slsklpsl'.split('')); m.barrel(29.0, 0, B + 0.5, 0.2, 0.5, { c: lin('#74614c') }); m.barrel(52.0, 0, B + 0.45, 0.18, 0.46, { c: lin('#74614c') }); garbe(m, 29.5, 0, B + 1.1, 0.5, 0.22, 0.8); garbe(m, 29.2, 0, B + 1.75, 0.2, 0.22, 0.8);
}
function haus(m) {
  const { x0, x1, z0, z1, wand: H, first: F } = HAUS, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; m.seed = 91; m.groundAO = true;
  m.box(cx, 0, cz, w, H, d, { ...BRUCH, skip: 'bt' }); m.box(cx, 0, cz, w + 0.16, 0.7, d + 0.16, { ...SOCKEL, taper: 0.04 }); for (const x of [x0, x1]) for (const z of [z0, z1]) for (let i = 0; i < 11; i++) { const q = i % 2; m.box(x + (x < cx ? 1 : -1) * (q ? 0.24 : 0.14), 0.7 + i * 0.355, z + (z < cz ? 1 : -1) * (q ? 0.14 : 0.24), q ? 0.52 : 0.32, 0.34, q ? 0.32 : 0.52, k(QUADER, 0.86 + 0.14 * hash2(i, x | 0, z | 0))); } // Eckquader
  for (let i = 0; i < 9; i++) { const x = x0 + 2.0 + i * (w - 4) / 8; if (i === 4) continue; m.archWindow(x, 3.72, z1, 0.22, 0.56, { fc: lin('#8f8777') }); }
  m.gable(cx, H, cz, w, d, F - H, { lay: LAY.SHINGLE, c: SCHINDELALT.c, sag: 0.17, ov: 0.34, og: 0.3, th: 0.11, gable: k(BRUCH, 0.95), edge: lin('#5a4a3a') }); m.at(45.6, F - 0.75, cz - 0.5, 0, q => { q.box(0, 0, 0, 0.62, 1.5, 0.5, k(BRUCH, 0.86)); q.box(0, 1.5, 0, 0.74, 0.1, 0.62, { ...k(QUADER, 0.8), skip: '' }); q.box(0, 1.6, 0, 0.40, 0.03, 0.3, T('#2b2724', LAY.PLAIN)); });
}
// Schranken im Westen, Osten und Sueden, was dahinter steht, und der Winkel im Nordosten
function seil(m, a, b, y, s = 0.09) { for (let i = 0; i < 4; i++) { const p = i / 4, q = (i + 1) / 4, h = t => y - s * 4 * t * (1 - t), P = t => [a[0] + (b[0] - a[0]) * t, h(t), a[1] + (b[1] - a[1]) * t]; m.beam(...P(p), ...P(q), 0.028, { ...SEIL, open: true }); } }
function schranken(m) {
  m.seed = 57; const reihe = (P, y = 0.66) => { P.forEach(([x, z], i) => { m.beam(x, 0, z, x + (m.rnd() - 0.5) * 0.05, 0.78, z + (m.rnd() - 0.5) * 0.05, 0.10, k(HELL, 0.8 + 0.3 * m.rnd())); if (i) { seil(m, P[i - 1], P[i], y); seil(m, P[i - 1], P[i], y - 0.30, 0.07); } }); };
  reihe([39.6, 42.0, 44.4, 46.8, 49.2, 51.4].map(z => [57.2, z])); reihe([39.6, 42.0, 44.4, 46.8, 49.2, 51.4].map(z => [26.8, z])); reihe([27.6, 30.0, 32.4, 34.6].map(x => [x, 53.2])); reihe([48.8, 51.2, 53.6, 56.0].map(x => [x, 53.2]));
  bank(m, 58.5, 42.4, 2.2, PI / 2); bank(m, 58.5, 47.4, 2.4, PI / 2); bank(m, 25.7, 42.6, 2.0, PI / 2); m.logs(25.6, 0, 47.2, 1.5, 4, { r: 0.11 }); m.cyl(26.1, 0, 49.3, 0.24, 0.22, 0.42, 9, { ...T('#5a4a3a', LAY.BARK), topO: BLASS }); m.beam(26.15, 0.42, 49.3, 26.5, 0.86, 49.2, 0.03, HOLZ); m.box(26.12, 0.40, 49.3, 0.05, 0.10, 0.15, EISEN);
  // Wassertrog mit Eimer an der Westecke des Gangs
  m.at(26.6, 0, 37.0, 0.08, q => { q.box(0, 0.10, 0, 0.55, 0.34, 1.55, { ...BRETT, skip: 't' }); for (const s of [-1, 1]) q.box(0, 0, s * 0.5, 0.62, 0.11, 0.12, EICHE); q.box(0, 0.36, 0, 0.45, 0.01, 1.45, { c: lin('#3d4a4c'), lay: LAY.METAL }); for (const s of [-1, 1]) { q.box(s * 0.25, 0.30, 0, 0.06, 0.16, 1.6, HELL); q.box(0, 0.30, s * 0.76, 0.52, 0.15, 0.06, HELL); } q.cyl(0.52, 0, 0.55, 0.11, 0.14, 0.26, 9, { ...BRETT, skip: 't' }); q.cyl(0.52, 0.20, 0.55, 0.142, 0.142, 0.02, 9, EISEN); });
  for (const [x, z, r, y] of [[30.4, 38.92, 0.05, 0], [31.35, 38.9, -0.06, 0], [30.9, 38.86, 0.02, 0.38]]) garbe(m, x, y, z, r, 0.21, 0.86); // Garben am Gelaender
  gestell(m, 51.6, 38.88, 1.35, 0, 'sskspl'.split(''));
  // Winkel im Nordosten: Schauer an der Ostmauer, Heu, Garben, ein zweiter Pfahl fuer die Lehrlinge
  m.at(58.3, 0, 33.2, -PI / 2, q => { for (const x of [-2.6, 0, 2.6]) { q.beam(x, 0, 0.95, x + 0.02, 1.62, 0.95, 0.12, HELL); q.beam(x, 0, -0.95, x, 2.3, -0.95, 0.12, EICHE); } q.beam(-2.7, 1.62, 0.95, 2.7, 1.60, 0.95, 0.13, HELL); q.lean(0, 1.66, 0, 5.4, 2.0, 0.78, { lay: LAY.SHINGLE, c: SCHINDEL.c, edge: lin('#5a4a3a'), ov: 0.3 }); q.box(-1.3, 0, -0.2, 1.9, 0.62, 1.1, { ...STROHALT, taper: 0.12 }); q.blob(-1.3, 0.55, -0.2, 0.72, { ...STROH, sq: 0.55, half: true, nu: 10, nv: 4, noise: 0.14 }); q.box(1.4, 0, -0.55, 1.6, 0.05, 0.5, BRETT); });
  m.blob(56.4, -0.04, 31.2, 0.85, { ...STROH, sq: 0.72, half: true, nu: 11, nv: 5, noise: 0.16 }); for (const [x, z, a] of [[55.0, 30.9, 0], [55.45, 31.35, 0], [54.7, 31.4, 0]]) garbe(m, x, 0, z, a, 0.17, 0.92, true); m.at(53.95, 0, 35.3, 0.3, q => { q.cyl(0, 0, 0, 0.075, 0.06, 0.95, 8, HELL); q.cyl(0, 0.42, 0, 0.10, 0.10, 0.28, 9, STROHALT); q.cyl(0, 0.52, 0, 0.106, 0.106, 0.02, 9, SEIL); });
  // Suedhof: Karren, Schleifstein, Faesser
  m.at(53.6, 0, 55.7, 0.5, q => { for (const s of [-1, 1]) q.at(0, 0.36, s * 0.52, 0, e => e.wheel(0, 0, 0, 0.36, { c: lin('#5a4a3a') })); q.box(0, 0.44, 0, 1.6, 0.05, 0.85, { ...BRETT, skip: '' }); for (const s of [-1, 1]) { q.box(0, 0.48, s * 0.42, 1.6, 0.26, 0.04, BRETT); q.beam(0.7, 0.42, s * 0.34, 2.0, 0.10, s * 0.28, 0.06, HELL); } q.box(-0.78, 0.48, 0, 0.04, 0.26, 0.82, BRETT); });
  for (const [x, z, r] of [[53.2, 55.5, 0.5], [53.7, 55.9, 0.5]]) garbe(m, x, 0.49, z, r, 0.2, 0.9); m.barrel(30.3, 0, 55.2, 0.22, 0.54, { c: lin('#74614c') }); m.barrel(30.85, 0, 55.45, 0.2, 0.5, { c: lin('#7d7466') }); m.crate(31.5, 0, 55.3, 0.42, { c: lin('#7d7466') });
  m.at(33.4, 0, 54.8, 0.3, q => { for (const s of [-1, 1]) { q.beam(s * 0.17, 0, 0.3, s * 0.13, 0.52, 0, 0.055, EICHE); q.beam(s * 0.17, 0, -0.3, s * 0.13, 0.52, 0, 0.055, EICHE); } q.push(); q.move(-0.055, 0.5, 0); q.rotZ(-PI / 2); q.cyl(0, 0, 0, 0.27, 0.27, 0.11, 18, { ...k(QUADER, 0.9), bottom: true }); q.pop(); q.beam(-0.26, 0.5, 0, 0.28, 0.5, 0, 0.035, EISEN); q.beam(0.27, 0.5, 0, 0.27, 0.36, 0.03, 0.03, EISEN); });
}
// Vor der Suedmauer: zurueckgelassenes Zeug vom letzten Sturm und ein Seil, hinter dem die Leute stehen
function vorfeld(m) {
  m.seed = 63; m.groundAO = true; const H = m.H, an = (x, z, a, f) => m.at(x, H(x, z), z, a, f);
  for (const [x, z, a] of [[25.6, 64.2, 0.4], [26.2, 65.0, 0.7], [25.9, 64.5, 0.5]]) an(x, z, a, q => { for (let i = 0; i < 7; i++) { const b = i / 7 * 6.283, r = i ? 0.10 : 0; q.beam(-0.7, 0.13 + S(b) * r, C(b) * r, 0.7, 0.13 + S(b + 0.3) * r, C(b + 0.3) * r, 0.055, { ...T('#6b5a44', LAY.BARK), open: true }); } for (const s of [-0.4, 0.4]) q.box(s, 0.0, 0, 0.05, 0.27, 0.27, { ...k(SEIL, 0.7), skip: '' }); }); // Faschinen
  an(24.8, 67.6, 0.5, q => { q.push(); q.rotX(-0.34); q.box(0, 0.02, 0, 1.3, 1.45, 0.07, { ...BRETT, skip: '' }); for (const y of [0.35, 1.1]) q.box(0, y, 0.05, 1.34, 0.09, 0.05, EICHE); q.pop(); q.beam(-0.4, 0, -0.9, -0.4, 1.05, -0.38, 0.07, EICHE); q.beam(0.4, 0, -0.9, 0.4, 1.05, -0.38, 0.07, EICHE); }); // Setzschild
  for (let i = 0; i < 6; i++) { const x = 38.9 + i * 0.12 - (i % 2) * 0.3, z = 61.7 + i * 0.35 % 1.1; an(x, z, m.rnd() * 6, q => q.box(0, -0.03, 0, 0.2 + m.rnd() * 0.18, 0.14 + m.rnd() * 0.12, 0.18 + m.rnd() * 0.12, { ...k(BRUCH, 0.8 + m.rnd() * 0.2), taper: 0.03 })); }
  const P = [[40.4, 65.2], [40.5, 67.4], [40.7, 69.6]]; P.forEach(([x, z], i) => { const y = H(x, z); m.beam(x, y, z, x, y + 0.78, z, 0.09, HELL); if (i) { const [a, b] = P[i - 1]; for (const h of [0.66, 0.36]) m.beam(a, H(a, b) + h, b, x, y + h - 0.02, z, 0.026, { ...SEIL, open: true }); } });
}
function wimpel(m, L) { for (const [x, z, y = 0] of L) m.flag(x, y, z, 1.15, 0.42, { pole: 3.1, cut: 1 }); }

export function requisiten(G, mat, { Y, H, ORTE, MITTE, BODEN }) {
  const alle = [], netz = (f, x, y, z, ry = 0, stoff = mat, wirft = true) => { const m = new Mesher(); m.seed = 5; m.H = (a, b) => H(a, b) - y; f(m); const e = new THREE.Mesh(m.toGeometry(), stoff); e.position.set(x, y, z); e.rotation.y = ry; e.castShadow = wirft; e.receiveShadow = true; G.add(e); alle.push(e); return e; }, auf = Y + 0.018, fest = e => { e.updateMatrix(); e.matrixAutoUpdate = false; return e; };
  const flach = (g, stoff, y) => { const e = new THREE.Mesh(g, stoff); e.position.set(MITTE.x, y, MITTE.z); e.receiveShadow = true; e.renderOrder = -5; G.add(e); alle.push(e); return fest(e); }; // zuerst gezeichnet: das teure Gelaende darunter faellt dem Tiefentest zum Opfer
  const hof = new THREE.PlaneGeometry(36, 36, 1, 1).rotateX(-PI / 2).translate(0, 0, -3); flach(hof, hofMaterial(MITTE), Y + 0.007); flach(dielen(BODEN), dielenMaterial(MITTE, ORTE.pfahl), auf);
  fest(netz(m => { const X = BODEN.w / 2 + 0.07, Z = BODEN.d / 2 + 0.07; for (const s of [-1, 1]) { m.beam(-X - 0.08, 0.0, s * Z, X + 0.08, 0.0, s * Z, 0.13, HELL); m.beam(s * X, 0.0, -Z, s * X, 0.0, Z, 0.13, HELL); } }, MITTE.x, Y, MITTE.z));
  fest(netz(m => streu(m, MITTE, ORTE.pfahl), 0, Y, 0, 0, mat, false)); fest(netz(laube, 0, Y, 0)); fest(netz(haus, 0, Y, 0)); fest(netz(schranken, 0, Y, 0)); fest(netz(vorfeld, 0, Y, 0));
  const rot = makeBuildMaterial({ bump: 0.02 }); fest(netz(m => wimpel(m, [[26.8, 38.9], [26.8, 52.4]]), 0, Y, 0)); fest(netz(m => wimpel(m, [[57.2, 38.9], [57.2, 52.4]]), 0, Y, 0, 0, rot)); // jede Seite des Kampfplatzes traegt die Farbe ihrer Mannschaft
  const D = { mauerHoehe: HOCH, stoffe: [mat, rot], alle, pfahl: netz(pfahl, ORTE.pfahl[0], auf, ORTE.pfahl[1]), pfahl2: netz(pfahl, ORTE.pfahl2[0], auf, ORTE.pfahl2[1], 0.3), scheibe: fest(netz(scheibe, ORTE.scheibe[0], Y, ORTE.scheibe[1])), mauer: fest(netz(mauer, ORTE.mauer[0], Y, ORTE.mauer[1] - 0.36, 0, nahMaterial(steinTex(), [0.55, 0.55], 0.012, Y))), leitern: fest(netz(leitern, ORTE.mauer[0], Y, ORTE.mauer[1] - 0.36)), grube: fest(netz(grube, ORTE.feuer[0], Y, ORTE.feuer[1])), werkbank: fest(netz(werkbank, ORTE.werkbank[0], auf, ORTE.werkbank[1])), stollen: fest(netz(stollen, ORTE.stollen[0], Y + 0.007, ORTE.stollen[1])) };
  const strohStoff = nahMaterial(strohTex(), [0.17, 0.30], 0.004); for (const n of ['pfahl', 'pfahl2']) D[n].add(netz(wickel, 0, 0, 0, 0, strohStoff));
  // Oberkante der Kulisse, haelt die Kamera aus Haus und Gang heraus
  D.hoch = (x, z) => (x < HAUS.x0 - 0.5 || x > HAUS.x1 + 0.5 || z < HAUS.z0 - 0.5 || z > GANG.vorn + 0.7 ? -9 : z < HAUS.z1 ? Y + HAUS.first : Y + 3.4);
  // Im Schaukampf und im Zweikampf sind Pfahl, Feuergrube und die Plaetze der Handwerker weggeraeumt. Der zweite Pfahl steht nur da, wenn zwei Schulen nebeneinander fechten (Regie.zuZweit)
  let zwei = false; D.pfahl2.visible = false; D.paar = an => { zwei = !!an; D.pfahl2.visible = zwei && D.pfahl.visible; }; D.raeum = leer => { if (D.pfahl.visible !== leer) return; D.pfahl.visible = D.grube.visible = D.werkbank.visible = D.stollen.visible = !leer; D.pfahl2.visible = zwei && !leer; }; D.ruecke = x => { D.pfahl2.position.x = x; };
  // Der Pfahl federt nach einem Treffer zurueck
  const W = { pfahl: { a: 0, r: 0, t: 0 }, pfahl2: { a: 0, r: 0, t: 0 } }; D.stoss = (was, von, wucht = 1) => { const w = W[was], P = D[was]?.position; if (!w) return; w.a = mn(1.4, 0.7 + wucht * 0.25); w.r = Math.atan2(P.x - von.x, P.z - von.z); w.t = 0; };
  D.frame = dt => { for (const n in W) { const w = W[n]; if (w.a <= 0) continue; w.t += dt; const a = w.a * 0.14 * exp(-w.t * 5.5) * S(w.t * 27 + 0.9), e = D[n], y = e.rotation.y; e.rotation.set(a * C(w.r), y, -a * S(w.r)); if (w.t > 1.1) { w.a = 0; e.rotation.set(0, y, 0); } } }; return D;
}
