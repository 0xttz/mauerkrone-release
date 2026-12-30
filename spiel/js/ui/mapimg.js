// Kartenbild im Stil einer kolorierten Handzeichnung: Schummerung, Schraffen, Uferlinien, gezeichneter Wald, Burgen in Spielerfarben.
// drawMap(ctx, karteOderWelt, { size, players, blips, base, fog })
//   size     Kantenlaenge in Pixeln (sonst Breite der Zeichenflaeche)
//   players  true = Spielerfarben aus der Partie (bei reinen Karten: Wappen mit Startnummer) oder eine Liste von Farben je Spieler
//   blips    true = Truppen als Punkte, oder eine Liste [{ x, z, c, r }]
//   base     nur das Gelaende, ohne Bauten und Weiler
//   fog      Uint8Array N², 0 = noch unbekannt (bleibt leeres Pergament)
//   mini     nur im Spiel: { me, px, zeichen? } für Durchgänge aus Spielersicht, Mindestgröße und Legende
// Das Grundbild entsteht einmal je Karte und Groesse und wird gemerkt; bei jedem Aufruf kommen nur Bauten, Mauern und gefallene Baeume neu dazu.
// Veraendert der Editor eine Karte, vorher forget(karte) rufen (oder forget(karte, [x0, z0, x1, z1]) fuer einen Ausschnitt).
import { TER, DEP } from '../data/terrain.js';
import { TEAM, teamHex } from '../data/teams.js';
import { BLD } from '../data/buildings.js';
import { WATER_Y } from '../data/balance.js';
import { hash2 } from '../core/rng.js';
import { clamp, lerp, smooth, TAU } from '../core/math.js';

const canvas = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`, mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
const INK = [44, 32, 22], PAPER = [233, 219, 188];
// Wasserfarben je Bodenart
const WASH = []; WASH[TER.GRASS] = [193, 199, 138]; WASH[TER.MEADOW] = [176, 192, 117]; WASH[TER.DRY] = [207, 201, 143]; WASH[TER.SAND] = [231, 214, 166]; WASH[TER.ROCK] = [196, 185, 166]; WASH[TER.DEEP] = [182, 192, 150]; WASH[TER.SHALLOW] = [186, 194, 148]; WASH[TER.MARSH] = [158, 166, 126]; WASH[TER.FOREST] = [137, 158, 92]; WASH[TER.DIRT] = [193, 199, 138];
const ORE = { [DEP.STONE]: [207, 203, 194], [DEP.IRON]: [190, 128, 94], [DEP.PITCH]: [104, 98, 84] };
const WATER = [[0, [164, 188, 188]], [0.22, [131, 167, 181]], [0.7, [92, 137, 168]], [1.4, [66, 108, 148]], [2.4, [50, 88, 130]]];
const water = d => { for (let i = 1; i < WATER.length; i++) if (d < WATER[i][0]) return mix(WATER[i - 1][1], WATER[i][1], (d - WATER[i - 1][0]) / (WATER[i][0] - WATER[i - 1][0])); return WATER[WATER.length - 1][1]; };

// weiches Rauschen -1..1
const fade = t => t * t * (3 - 2 * t);
function vn(x, z, s) { const i = Math.floor(x), j = Math.floor(z), u = fade(x - i), v = fade(z - j), a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; }

// ---------- Vorrat ----------
const CACHE = new WeakMap(); // Karte -> { f: Felder, imgs: Map(Groesse -> Bilder) }
export function forget(map, rect) { const C = CACHE.get(map); if (!C) return; if (!rect) { CACHE.delete(map); return; } C.f = fields(map, C.h = map.h); for (const [n, I] of C.imgs) { C.f.schnee = I.schnee; paint(I.g, C.f, n, rect, I.fixed); I.woodSig = -1; } }
function store(map, h) { let C = CACHE.get(map); if (!C) CACHE.set(map, C = { h, f: fields(map, h), imgs: new Map() }); return C; }
function image(map, h, n, fixed, schnee = false) { const C = store(map, h); let I = C.imgs.get(n); if (!I || I.fixed !== fixed || I.schnee !== schnee) { C.f.schnee = schnee; const c = canvas(n, n), g = c.getContext('2d'); I = { c, g, fixed, schnee, wood: null, woodSig: -1 }; paint(g, C.f, n, null, fixed); C.imgs.set(n, I); if (C.imgs.size > 3) C.imgs.delete(C.imgs.keys().next().value); } return I; }

// Felder, die beim Malen gebraucht werden: Gefaelle je Eckpunkt (fein und grob), Hoehen
function fields(map, h) {
  const N = map.N, C = N + 1, soft = blur(h, C, 1), wide = blur(blur(h, C, 4), C, 3), G = f => { const x = new Float32Array(C * C), z = new Float32Array(C * C); for (let b = 0, i = 0; b < C; b++) for (let a = 0; a < C; a++, i++) { const l = a ? i - 1 : i, r = a < N ? i + 1 : i, u = b ? i - C : i, d = b < N ? i + C : i; x[i] = (f[r] - f[l]) / (r - l); z[i] = (f[d] - f[u]) / ((d - u) / C); } return [x, z]; };
  const [gx, gz] = G(soft), [wx, wz] = G(wide), ter = map.ter, road = new Float32Array(N * N); // Wege weich gezeichnet, damit keine Treppen entstehen
  for (let z = 1, i; z < N - 1; z++) for (let x = 1; x < N - 1; x++) { i = z * N + x; let e = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (ter[i + b * N + a] === TER.DIRT) e += (2 - Math.abs(a)) * (2 - Math.abs(b)); road[i] = e / 16; } return { map, N, C, h, soft, gx, gz, wx, wz, road };
}
function blur(a, C, r) { // Kastenmittel, Raender mit weniger Werten
  const t = new Float32Array(C * C), o = new Float32Array(C * C); for (let z = 0; z < C; z++) { let s = 0, n = 0; for (let x = -r; x < C; x++) { if (x + r < C) { s += a[z * C + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[z * C + x - r - 1]; n--; } if (x >= 0) t[z * C + x] = s / n; } }
  for (let x = 0; x < C; x++) { let s = 0, n = 0; for (let z = -r; z < C; z++) { if (z + r < C) { s += t[(z + r) * C + x]; n++; } if (z - r - 1 >= 0) { s -= t[(z - r - 1) * C + x]; n--; } if (z >= 0) o[z * C + x] = s / n; } } return o;
}

// ---------- Gelaende malen ----------
function paint(g, F, n, rect, fixed) {
  const { map, N, C, h, gx, gz, wx, wz, road } = F, { ter, dep } = map, s = n / N, sd = (map.seed || 1) % 9973, x0 = rect ? clamp(Math.floor((rect[0] - 3) * s), 0, n) : 0, y0 = rect ? clamp(Math.floor((rect[1] - 3) * s), 0, n) : 0, x1 = rect ? clamp(Math.ceil((rect[2] + 3) * s), 0, n) : n, y1 = rect ? clamp(Math.ceil((rect[3] + 3) * s), 0, n) : n, w = x1 - x0, hh = y1 - y0; if (w <= 0 || hh <= 0) return;
  const D = g.createImageData(w, hh), q = D.data, ink = 1.05 * Math.max(1, n / 620);
  const tile = (x, z) => clamp(z, 0, N - 1) * N + clamp(x, 0, N - 1);
  for (let y = y0, o = 0; y < y1; y++) for (let x = x0; x < x1; x++, o += 4) {
    const X = (x + 0.5) / s, Z = (y + 0.5) / s, xi = Math.min(N - 1, X | 0), zi = Math.min(N - 1, Z | 0), u = X - xi, v = Z - zi, c = zi * C + xi, a00 = (1 - u) * (1 - v), a10 = u * (1 - v), a01 = (1 - u) * v, a11 = u * v, B = f => f[c] * a00 + f[c + 1] * a10 + f[c + C] * a01 + f[c + C + 1] * a11;
    const y3 = B(h), hx = B(gx), hz = B(gz), lum = (hx + hz) * 0.72, big = (B(wx) + B(wz)) * 0.9, depth = WATER_Y - y3, slope = Math.sqrt(hx * hx + hz * hz), px = Math.max(0.03, slope) / s; // px: Hoehenunterschied je Pixel
    const n1 = vn(X * 0.36, Z * 0.36, sd + 1), n2 = vn(X * 0.36, Z * 0.36, sd + 2), n3 = vn(X * 0.07, Z * 0.07, sd + 3), n4 = vn(X * 1.3, Z * 1.3, sd + 4); // Handzittern, Farbwolken, Koernung
    // Bodenfarbe aus vier Nachbarkacheln, Raender leicht verwackelt
    const jx = X - 0.5 + n1 * 1.05 + n4 * 0.16, jz = Z - 0.5 + n2 * 1.05 - n4 * 0.16, tx = Math.floor(jx), tz = Math.floor(jz), fu = smooth(0.12, 0.88, jx - tx), fv = smooth(0.12, 0.88, jz - tz), T = [tile(tx, tz), tile(tx + 1, tz), tile(tx, tz + 1), tile(tx + 1, tz + 1)], W = [(1 - fu) * (1 - fv), fu * (1 - fv), (1 - fu) * fv, fu * fv];
    let r = 0, gg = 0, b = 0, fo = 0, dirt = 0; for (let k = 0; k < 4; k++) { const i = T[k], e = W[k], f = dep[i] ? ORE[dep[i]] : WASH[ter[i]]; r += f[0] * e; gg += f[1] * e; b += f[2] * e; if (ter[i] === TER.FOREST) fo += e; }
    { const jx = X - 0.5 + n3 * 0.5, jz = Z - 0.5 - n3 * 0.5, a = Math.floor(jx), c = Math.floor(jz), u = jx - a, v = jz - c; dirt = (road[tile(a, c)] * (1 - u) + road[tile(a + 1, c)] * u) * (1 - v) + (road[tile(a, c + 1)] * (1 - u) + road[tile(a + 1, c + 1)] * u) * v; }
    if (depth > 0) {
      const f = water(depth), l = Math.max(0, 1 - depth / px / ink * 0.8), rings = [0.16, 0.36, 0.62].reduce((m, e, k) => Math.max(m, (1 - Math.min(1, Math.abs(depth - e) / px / ink * 1.15)) * (0.42 - k * 0.11)), 0), k = 1 + n3 * 0.05 + n4 * 0.012 + big * 0.12; r = f[0] * k; gg = f[1] * k; b = f[2] * k; const t = Math.max(l * 0.85, slope > 0.05 ? rings : 0); r = lerp(r, 38, t); gg = lerp(gg, 58, t); b = lerp(b, 78, t);
    } else {
      // hoehere Lagen heller, Taeler satter; dann Farbwolken und Schummerung
      const up = smooth(1.5, 9, y3); r = lerp(r, 226, up * 0.42); gg = lerp(gg, 214, up * 0.42); b = lerp(b, 186, up * 0.42); const cloud = 1 + n3 * 0.055 + n4 * 0.018; r *= cloud; gg *= cloud * (1 + n3 * 0.012); b *= cloud * (1 - n3 * 0.02);
      if (dirt > 0.02) { const e = smooth(0.3, 0.42, dirt), edge = smooth(0.19, 0.31, dirt) * (1 - smooth(0.35, 0.48, dirt)); r = lerp(lerp(r, 222, e), 122, edge * 0.55); gg = lerp(lerp(gg, 196, e), 92, edge * 0.55); b = lerp(lerp(b, 150, e), 58, edge * 0.55); }
      if (fo > 0.02 && fo < 0.98) { const e = Math.max(0, 1 - Math.abs(fo - 0.5) * 3.4) * 0.26; r = lerp(r, 74, e); gg = lerp(gg, 90, e); b = lerp(b, 44, e); }
      const rk = smooth(0.72, 1.3, slope); if (rk > 0) { const k = rk * 0.62; r = lerp(r, 172, k); gg = lerp(gg, 152, k); b = lerp(b, 128, k); } // Fels: hier kommt niemand hinauf
      const L = clamp(lum * 0.92 + big * 1.6, -1.15, 1), sh = Math.max(0, -L), hi = Math.max(0, L) * (1 - rk * 0.5); if (sh > 0) { const k = Math.min(0.72, sh * 0.78); r = lerp(r, 70, k); gg = lerp(gg, 58, k); b = lerp(b, 62, k); } if (hi > 0) { const k = Math.min(0.62, hi * 0.6); r = lerp(r, 252, k); gg = lerp(gg, 243, k); b = lerp(b, 214, k); }
      const l = Math.max(0, 1 - -depth / px / ink); if (l > 0) { r = lerp(r, INK[0], l * 0.8); gg = lerp(gg, INK[1] + 8, l * 0.8); b = lerp(b, INK[2] + 18, l * 0.8); } // Uferlinie
    }
    if (F.schnee && depth <= 0) { const k = 0.72 - fo * 0.3, l = (r + gg + b) / 3; r = lerp(r, l * 0.35 + 146, k); gg = lerp(gg, l * 0.35 + 149, k); b = lerp(b, l * 0.35 + 150, k); } // Schnee: Farbe weicht, Schummerung und Ufer bleiben
    if (map.eisZone) {
      const ez = map.eisZone, ex = (X - ez.x) / ez.rx, ey = (Z - ez.z) / ez.rz, ed = Math.sqrt(ex * ex + ey * ey), ir = Math.hypot(X - ez.x, Z - ez.z);
      if (ed <= 1.0 && ir > 3.6) {
        const edge = smooth(0.84, 1.0, ed), ice = 0.88;
        r = lerp(lerp(r, 178 + n3 * 12, ice), 78, edge * 0.55);
        gg = lerp(lerp(gg, 210 + n3 * 10, ice), 104, edge * 0.55);
        b = lerp(lerp(b, 226 + n3 * 8, ice), 124, edge * 0.55);
      }
    }
    // Nur im HUD. Das Wegbett folgt derselben weichen Linie wie im Kartenbuch.
    // Betretbares Flachwasser nach dem Gelände der Wegfindung, nicht nach der Wassertiefe schätzen.
    if (fixed) {
      const i = zi * N + xi;
      if (ter[i] === TER.SHALLOW && !fixed[i]) {
        r = lerp(r, 157, 0.72); gg = lerp(gg, 200, 0.72); b = lerp(b, 191, 0.72);
      } else if (dirt > 0.08 && depth <= 0) {
        const rand = smooth(0.1, 0.27, dirt) * 0.8, kern = smooth(0.27, 0.47, dirt);
        r = lerp(lerp(r, 96, rand), 241, kern); gg = lerp(lerp(gg, 57, rand), 207, kern); b = lerp(lerp(b, 33, rand), 145, kern);
      }
    }
    // Pergament: Fasern und Koernung
    const pa = 0.965 + 0.05 * hash2(x, y, 7) + 0.022 * vn(x * 0.045, y * 0.31, 11); q[o] = r * pa; q[o + 1] = gg * pa; q[o + 2] = b * pa * 0.99; q[o + 3] = 255;
  }
  g.putImageData(D, x0, y0); g.save(); g.beginPath(); g.rect(x0, y0, w, hh); g.clip(); marks(g, F, n, [x0 / s, y0 / s, x1 / s, y1 / s], fixed); g.restore();
}
// Federzeichnung: Schraffen am Hang, Moorstriche, Zeichen fuer Vorkommen
function marks(g, F, n, [ax, az, bx, bz], fixed) {
  const { map, N, C, h, gx, gz } = F, { ter, dep } = map, s = n / N, u = Math.max(0.75, n / 640), st = Math.max(1.05, 5.2 / s), sd = (map.seed || 1) % 9973; g.lineCap = 'round';
  const P = [new Path2D(), new Path2D(), new Path2D()], put = (p, x, z, X, Z) => { p.moveTo(x * s, z * s); p.lineTo(X * s, Z * s); };
  for (let z = Math.floor(az / st) * st; z < bz; z += st) for (let x = Math.floor(ax / st) * st; x < bx; x += st) {
    const a = Math.round(x / st), b = Math.round(z / st), X = x + hash2(a, b, sd) * st, Z = z + hash2(a, b, sd + 1) * st; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const c = (Z | 0) * C + (X | 0); if (h[c] < WATER_Y + 0.05) continue; const dx = gx[c], dz = gz[c], q = Math.sqrt(dx * dx + dz * dz); if (q < 0.4) continue;
    const L = Math.min(2.3, 0.7 + q * 1.1) * (0.7 + 0.6 * hash2(a, b, sd + 2)) * Math.max(1, 3.2 / s) * 0.9, lit = (dx + dz) / q; put(P[lit < -0.25 ? (q > 0.85 ? 2 : 1) : q > 0.95 ? 1 : 0], X, Z, X - dx / q * L, Z - dz / q * L);
  }
  g.lineWidth = 0.75 * u; g.strokeStyle = rgb([92, 70, 50], 0.22); g.stroke(P[0]); g.lineWidth = 0.9 * u; g.strokeStyle = rgb([70, 52, 40], 0.42); g.stroke(P[1]); g.lineWidth = 1.1 * u; g.strokeStyle = rgb([48, 35, 30], 0.6); g.stroke(P[2]);
  if (fixed) {
    // Kurze Wellen nur in der Furt, keine Kette von Punkten längs der Ufer.
    const frei = i => ter[i] === TER.SHALLOW && !fixed[i];
    g.beginPath();
    for (let z = Math.max(1, Math.floor(az)); z < Math.min(bz, N - 1); z++) for (let x = Math.max(1, Math.floor(ax)); x < Math.min(bx, N - 1); x++) {
      const i = z * N + x;
      if (!frei(i) || !frei(i + 1) || !frei(i - N) || !frei(i + N) || (x + 3 * z) % 5 || z % 2) continue;
      const y = (z + 0.35 + hash2(x, z, sd) * 0.5) * s;
      g.moveTo(x * s, y); g.quadraticCurveTo((x + 1) * s, y - s * 0.6, (x + 2) * s, y);
    }
    g.strokeStyle = '#fff5ce'; g.lineWidth = Math.max(0.8, n / 310); g.stroke();
  }
  // Moor: waagrechte Striche mit Grasbuescheln
  const m = new Path2D(), k = Math.max(1.7, 7 / s); for (let z = Math.floor(az / k) * k; z < bz; z += k) for (let x = Math.floor(ax / k) * k; x < bx; x += k) { const a = Math.round(x / k), b = Math.round(z / k), X = x + hash2(a, b, sd + 5) * k, Z = z + hash2(a, b, sd + 6) * k * 0.6; if (X < 1 || Z < 1 || X >= N - 1 || Z >= N - 1) continue; const i = (Z | 0) * N + (X | 0); if (ter[i] !== TER.MARSH || dep[i] || hash2(a, b, sd + 7) < 0.25) continue; const L = Math.max(0.7, 2.6 / s) * (0.7 + 0.7 * hash2(a, b, sd + 8)); put(m, X - L, Z, X + L, Z); if (hash2(a, b, sd + 9) < 0.45) { const t = Math.max(0.5, 2.1 / s); put(m, X - t * 0.5, Z - t * 0.9, X - t * 0.2, Z - 0.1); put(m, X, Z - t * 1.2, X, Z - 0.1); put(m, X + t * 0.5, Z - t * 0.9, X + t * 0.2, Z - 0.1); } } g.lineWidth = 0.85 * u; g.strokeStyle = rgb([58, 66, 44], 0.62); g.stroke(m);
  const au = new Path2D(), ka = Math.max(2.6, 10 / s); for (let z = Math.floor(az / ka) * ka; z < bz; z += ka) for (let x = Math.floor(ax / ka) * ka; x < bx; x += ka) { const a = Math.round(x / ka), b = Math.round(z / ka), X = x + hash2(a, b, sd + 21) * ka, Z = z + hash2(a, b, sd + 22) * ka; if (X < 1 || Z < 1 || X >= N - 1 || Z >= N - 1 || ter[(Z | 0) * N + (X | 0)] !== TER.MEADOW || hash2(a, b, sd + 23) < 0.3) continue; const t = Math.max(0.55, 2.2 / s); put(au, X - t * 0.6, Z - t * 0.55, X - t * 0.15, Z); put(au, X, Z - t * 0.9, X, Z); put(au, X + t * 0.6, Z - t * 0.55, X + t * 0.15, Z); } g.lineWidth = 0.8 * u; g.strokeStyle = rgb([84, 112, 44], 0.6); g.stroke(au);
  // Vorkommen: Steine, Erzbrocken, Pechlachen
  const kd = Math.max(1.35, 5.4 / s); for (let z = Math.floor(az / kd) * kd; z < bz; z += kd) for (let x = Math.floor(ax / kd) * kd; x < bx; x += kd) {
    const a = Math.round(x / kd), b = Math.round(z / kd), X = x + (0.2 + 0.6 * hash2(a, b, sd + 11)) * kd, Z = z + (0.2 + 0.6 * hash2(a, b, sd + 12)) * kd; if (X < 1 || Z < 1 || X >= N - 1 || Z >= N - 1) continue; const t = dep[(Z | 0) * N + (X | 0)]; if (!t || hash2(a, b, sd + 13) < 0.12) continue; const r = Math.max(0.55, 2.3 / s) * (0.75 + 0.5 * hash2(a, b, sd + 14)) * s, px = X * s, pz = Z * s; g.lineWidth = 0.8 * u; g.strokeStyle = rgb(INK, 0.8);
    if (t === DEP.PITCH) { g.fillStyle = rgb([38, 34, 32], 0.9); g.beginPath(); g.ellipse(px, pz, r * 1.15, r * 0.62, 0, 0, TAU); g.fill(); g.fillStyle = rgb([176, 172, 160], 0.7); g.fillRect(px - r * 0.5, pz - r * 0.3, r * 0.55, Math.max(0.6, r * 0.16)); } else { const w = hash2(a, b, sd + 15) * TAU; g.beginPath(); for (let e = 0; e < 5; e++) { const f = w + e / 5 * TAU, l = r * (0.75 + 0.35 * hash2(a * 7 + e, b, sd + 16)); g.lineTo(px + Math.cos(f) * l, pz + Math.sin(f) * l * 0.82); } g.closePath(); g.fillStyle = t === DEP.STONE ? rgb([236, 232, 222]) : rgb([172, 84, 52]); g.fill(); g.stroke(); g.fillStyle = rgb(t === DEP.STONE ? [138, 132, 124] : [98, 42, 28], 0.6); g.beginPath(); g.ellipse(px + r * 0.22, pz + r * 0.24, r * 0.5, r * 0.36, 0.5, 0, TAU); g.fill(); }
  }
}

// ---------- Wald ----------
const LEAF = [[62, 92, 62], [112, 138, 62], [150, 162, 92], [84, 108, 72], [122, 134, 64], [142, 146, 78]], SPR = new Map(); // Fichte, Buche, Birke, Kiefer, Eiche, Laerche
function sprite(k, r, schnee) { // gezeichneter Baum, zwei Formen je Art
  const id = k + (schnee ? 's|' : '|') + r.toFixed(2); let c = SPR.get(id); if (c) return c; const W = Math.ceil(r * 3.4) + 4, m = W / 2, f = schnee ? mix(LEAF[k % 6], [196, 200, 198], 0.62) : LEAF[k % 6], v = k >= 6, needle = k % 6 === 0 || k % 6 === 5 || k % 6 === 3; c = canvas(W, W); const g = c.getContext('2d'), lw = Math.max(0.55, r * 0.17); g.lineJoin = 'round';
  g.fillStyle = rgb([40, 34, 34], 0.3); g.beginPath(); g.ellipse(m + r * 0.5, m + r * 0.72, r * 0.95, r * 0.42, 0.25, 0, TAU); g.fill(); g.strokeStyle = rgb([36, 40, 26], 0.85); g.lineWidth = lw; const body = () => { g.beginPath(); if (needle) { const t = v ? 1.5 : 1.75, b = v ? 0.8 : 0.72; g.moveTo(m, m - r * t); g.lineTo(m + r * b, m + r * 0.55); g.quadraticCurveTo(m, m + r * 0.95, m - r * b, m + r * 0.55); g.closePath(); } else { g.ellipse(m, m - r * 0.2, r * (v ? 0.98 : 0.88), r * (v ? 0.86 : 0.98), 0, 0, TAU); } };
  g.fillStyle = rgb(f); body(); g.fill(); g.save(); g.clip(); g.fillStyle = rgb(mix(f, [255, 250, 205], 0.38)); g.beginPath(); g.ellipse(m - r * 0.42, m - r * 0.55, r * 0.7, r * 0.8, 0.5, 0, TAU); g.fill(); g.fillStyle = rgb(mix(f, [24, 34, 30], 0.42), 0.85); g.beginPath(); g.ellipse(m + r * 0.72, m + r * 0.42, r * 0.72, r * 0.95, 0.5, 0, TAU); g.fill(); g.restore(); body(); g.stroke();
  if (SPR.size > 160) SPR.clear(); SPR.set(id, c); return c;
}
function woods(I, trees, n, N) { // Baumschicht nur neu malen, wenn sich am Bestand etwas getan hat
  let sig = 0; for (const t of trees) if (t.st !== 2) sig += 1 + (t.g > 0.6 ? 1 : 0); sig = sig * 31 + trees.length; if (sig === I.woodSig) return I.wood; I.woodSig = sig; const c = I.wood ||= canvas(n, n), g = c.getContext('2d'), s = n / N; g.clearRect(0, 0, n, n); const L = trees.filter(t => t.st !== 2).sort((a, b) => a.z - b.z || a.x - b.x), base = Math.max(1.75, s * 0.74);
  for (const t of L) { const r = Math.round(base * (0.55 + 0.45 * (t.g ?? 1)) * (0.82 + 0.3 * ((t.s ?? 1) - 0.64)) * 4) / 4, k = (t.k | 0) + (hash2(t.x * 8 | 0, t.z * 8 | 0, 3) > 0.5 ? 6 : 0), i = sprite(k, r, I.schnee); g.drawImage(i, Math.round((t.x * s - i.width / 2) * 2) / 2, Math.round((t.z * s - i.height / 2 - r * 0.25) * 2) / 2); } return c;
}

// ---------- Bauten ----------
const STONE = [232, 223, 204], WARM = [214, 176, 122], TON = { food: 0.3, res: 0.2, craft: 0.12, town: 0, court: 0.06, mil: -0.22, castle: 0.35 };
const roof = (c, cat) => { const t = TON[cat] || 0; return t < 0 ? mix(c, INK, -t) : mix(c, WARM, t); }; // Spielerfarbe, je Gattung waermer oder dunkler
function house(g, x, y, w, h, c, lw, dark = 0.34) { // Dach mit First, Licht von links oben
  g.fillStyle = rgb([30, 22, 18], 0.36); g.fillRect(x + lw, y + lw, w, h); g.fillStyle = rgb(w < 7 ? mix(INK, c, 0.4) : INK); g.fillRect(x, y, w, h); const b = Math.min(lw, w / 6, h / 6), W = w - 2 * b, H = h - 2 * b; g.fillStyle = rgb(mix(c, [255, 246, 222], 0.3)); if (w >= h) { g.fillRect(x + b, y + b, W, H / 2); g.fillStyle = rgb(mix(c, [26, 16, 14], dark)); g.fillRect(x + b, y + b + H / 2, W, H / 2); } else { g.fillRect(x + b, y + b, W / 2, H); g.fillStyle = rgb(mix(c, [26, 16, 14], dark)); g.fillRect(x + b + W / 2, y + b, W / 2, H); }
}
function field(g, x, y, w, h, t, c, lw, s) { // Felder und Gaerten: Pflugreihen in Fruchtfarbe
  const f = { wheat: [222, 184, 86], hopyard: [128, 150, 70], vineyard: [140, 128, 84], orchard: [150, 170, 92], cabbage: [132, 168, 100], dairy: [184, 196, 128], sheep: [190, 198, 140], garden: [186, 128, 120], bees: [196, 184, 110], tourney: [206, 182, 128], pond: [104, 148, 168] }[t]; g.fillStyle = rgb(f); g.fillRect(x, y, w, h); g.strokeStyle = rgb(mix(f, INK, 0.45), 0.7); g.lineWidth = Math.max(0.5, lw * 0.5); g.beginPath();
  if (t === 'orchard' || t === 'bees') { const k = Math.max(2.2, s * 1.7); g.fillStyle = rgb(mix(f, INK, 0.42)); for (let b = k * 0.7; b < h - k * 0.3; b += k) for (let a = k * 0.7; a < w - k * 0.3; a += k) { g.moveTo(x + a + k * 0.28, y + b); g.arc(x + a, y + b, k * 0.28, 0, TAU); } g.fill(); } else if (t !== 'pond' && t !== 'dairy' && t !== 'sheep' && t !== 'tourney') { const k = Math.max(1.8, s * 0.95); for (let a = k * 0.6; a < h; a += k) { g.moveTo(x + 0.5, y + a); g.lineTo(x + w - 0.5, y + a); } g.stroke(); }
  g.strokeStyle = rgb(mix(c, INK, 0.25), 0.95); g.lineWidth = lw * 0.9; g.strokeRect(x + lw * 0.4, y + lw * 0.4, w - lw * 0.8, h - lw * 0.8);
}
const FIELD = new Set(['wheat', 'hopyard', 'vineyard', 'orchard', 'cabbage', 'dairy', 'sheep', 'garden', 'bees', 'tourney', 'pond']);
function hamlet(g, x, z, s, c, lw) { for (const [a, b, w, h] of [[-2.7, -2.3, 2.5, 1.9], [0.7, -2.7, 1.9, 2.5], [-2.3, 0.7, 1.9, 2.4], [0.8, 0.9, 2.5, 1.9]]) house(g, (x + a) * s, (z + b) * s, Math.max(3, w * s), Math.max(2.6, h * s), c, lw * 0.8); }
function tents(g, x, z, s, lw) { for (const [a, b] of [[-1.5, 0.2], [1.5, 0.4], [0, -1.5]]) { const X = (x + a) * s, Y = (z + b) * s, r = Math.max(2.6, s * 1.35); g.beginPath(); g.moveTo(X, Y - r); g.lineTo(X + r * 0.95, Y + r * 0.75); g.lineTo(X - r * 0.95, Y + r * 0.75); g.closePath(); g.fillStyle = rgb([134, 44, 34]); g.fill(); g.strokeStyle = rgb(INK); g.lineWidth = lw * 0.9; g.stroke(); g.beginPath(); g.moveTo(X, Y - r * 0.4); g.lineTo(X + r * 0.3, Y + r * 0.75); g.lineTo(X - r * 0.3, Y + r * 0.75); g.fillStyle = rgb([44, 20, 16]); g.fill(); } }
function keep(g, b, s, c, lw) { // Hauptburg: vier Ecktuerme, Pallas, Banner
  const x = b.x * s, y = b.z * s, w = b.w * s, h = b.d * s, t = Math.max(3, w * 0.3); g.fillStyle = rgb([30, 22, 18], 0.4); g.fillRect(x + lw * 1.5, y + lw * 1.5, w, h); g.fillStyle = rgb(INK); g.fillRect(x, y, w, h); g.fillStyle = rgb(STONE); g.fillRect(x + lw, y + lw, w - 2 * lw, h - 2 * lw); house(g, x + w * 0.24, y + h * 0.24, w * 0.52, h * 0.52, c, lw * 0.8); for (const [a, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const X = x + a * (w - t) + (a ? lw : -lw), Y = y + q * (h - t) + (q ? lw : -lw); g.fillStyle = rgb(INK); g.fillRect(X, Y, t, t); g.fillStyle = rgb(mix(c, [255, 246, 222], 0.18)); g.fillRect(X + lw * 0.8, Y + lw * 0.8, t - lw * 1.6, t - lw * 1.6); }
}
// Nur auf der kleinen Spielkarte. Die gleichen Federzeichen stehen in der Legende.
export function ortZeichen(g, t, x, y, k, farbe) {
  const c = farbe ? (typeof farbe === 'string' ? hex(farbe) : farbe) : t === 'hamlet' ? [174, 88, 44] : [180, 50, 29];
  g.save(); g.translate(x, y); g.scale(k, k); g.lineJoin = 'round';
  if (t === 'gate' || t === 'zu') durchfahrt(g, 0, 0, 11, 6, 1.5, 0, t === 'gate', c);
  else if (t === 'furt') {
    g.fillStyle = '#426c94'; g.fillRect(-6, -5, 12, 10); g.fillStyle = '#94cdca'; g.fillRect(-6, -2.5, 12, 5);
    g.strokeStyle = '#fff5ce'; g.lineWidth = 1.15; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-5, -1.3); g.quadraticCurveTo(-3, -2, -1.2, -1);
    g.moveTo(1, 1); g.quadraticCurveTo(3, 1.6, 5, .6); g.stroke();
  } else if (t === 'keep') {
    keep(g, { x: -5, z: -5, w: 10, d: 10 }, 1, c, .9);
    // Aus dem Pergament gesetzte Lichtkanten nur für die Türme der Minikarte.
    g.fillStyle = '#ffefc0';
    for (const a of [-5, 3]) for (const b of [-5, 3]) g.fillRect(a, b, 1.25, .6);
  } else if (t === 'hamlet') {
    g.fillStyle = '#f8dfaa';
    g.beginPath(); g.moveTo(-5.3, -3.4); g.lineTo(-2, -5); g.lineTo(4.7, -4); g.lineTo(4.6, 4.8); g.lineTo(-4.9, 4.2); g.closePath(); g.fill();
    hamlet(g, 0, 0, 1.65, c, 0.85);
  } else if (t === 'camp' || t === 'siegetent') {
    // Helle Leinwand auf der Lichtseite hebt die Zelte vom Waldrand ab.
    for (const [a, b] of t === 'camp' ? [[0, -2.5], [-2.7, 1.5], [2.7, 1.5]] : [[0, 0]]) {
      g.beginPath(); g.moveTo(a, b - 3.4); g.lineTo(a + 3.4, b + 2.5); g.lineTo(a - 3.4, b + 2.5); g.closePath();
      g.strokeStyle = '#fff1cb'; g.lineWidth = 2.3; g.stroke();
      g.strokeStyle = '#361e13'; g.lineWidth = 1.2; g.stroke(); g.fillStyle = rgb(c); g.fill();
      g.beginPath(); g.moveTo(a, b - 3.4); g.lineTo(a - 1, b + 2.5); g.lineTo(a - 3.4, b + 2.5); g.fillStyle = '#efb378'; g.fill();
      g.beginPath(); g.moveTo(a, b - .6); g.lineTo(a + .95, b + 2.5); g.lineTo(a - 1, b + 2.5); g.fillStyle = '#411f14'; g.fill();
    }
  }
  g.restore();
}

function durchfahrt(g, x, y, w, h, px, quer, frei, c) {
  g.save(); g.translate(x, y); if (quer) g.rotate(Math.PI / 2);
  const a = Math.max(3.5 * px, (quer ? h : w) / 2), b = Math.max(2.3 * px, (quer ? w : h) / 2), l = a * 0.36;
  g.fillStyle = rgb(INK); g.fillRect(-a, -b, a * 2, b * 2);
  for (const x of [-a, l]) {
    g.fillStyle = rgb(c); g.fillRect(x + px * 0.4, -b + px * 0.5, a - l - px * 0.8, 2 * b - px);
    g.fillStyle = rgb(STONE); g.fillRect(x + px * 0.4, -b + px * 0.5, a - l - px * 0.8, px * 0.65);
  }
  g.fillStyle = frei ? '#fff1bd' : '#98523a'; g.fillRect(-l, -b, l * 2, 2 * b);
  if (!frei) {
    g.fillStyle = rgb(INK); g.fillRect(-l, -px * .7, l * 2, px * 1.4);
    g.fillRect(-px * .28, -b, px * .56, b * 2);
  }
  g.restore();
}
function castles(g, w, n, col, hide, mini) {
  const N = w.N, s = n / N, lw = Math.max(0.8, n / 640), S = N * N, L = new Map(), moat = new Path2D(), pal = new Path2D(), pit = new Path2D(), nah = s > 4.4, fest = i => { if (w.wk[i] > 1) return true; const b = w.occ[i] && w.bld(w.occ[i]), d = b && BLD[b.t]; return !!d && (d.tower || d.gate); }; let any = 0, pn = 0;
  // Mauer: dunkler Rand, Wehrgang in Spielerfarbe, von nahem helle Zinnen auf den freien Kanten
  for (let i = 0; i < S; i++) {
    const k = w.wk[i], X = i % N, Z = (i / N) | 0, x = X * s, y = Z * s; if (w.moat[i] === 2) { moat.rect(x, y, s, s); any++; } else if (w.moat[i] === 1) pit.rect(x, y, s, s); if (!k) continue; if (k === 1) { pal.rect(x + s * 0.12, y + s * 0.12, s * 0.76, s * 0.76); pn++; continue; }
    const id = w.wown[i]; let p = L.get(id); if (!p) L.set(id, p = [new Path2D(), new Path2D(), new Path2D()]); const c = k === 3 ? Math.max(0.7, s * 0.26) : Math.max(0.5, s * 0.14), q = nah ? s * 0.3 : Math.max(0.6, Math.min(lw * 0.9, s * 0.24)), l = fest(i - 1), r = fest(i + 1), o = fest(i - N), u = fest(i + N), x0 = x - c, y0 = y - c, x1 = x + s + c, y1 = y + s + c; p[0].rect(x0, y0, x1 - x0, y1 - y0);
    p[1].rect(l ? x - 0.3 : x0 + q, o ? y - 0.3 : y0 + q, (r ? x + s + 0.3 : x1 - q) - (l ? x - 0.3 : x0 + q), (u ? y + s + 0.3 : y1 - q) - (o ? y - 0.3 : y0 + q)); if (!nah) continue; const t = Math.max(0.5, s * 0.07), m = s * 0.3, e = q - t * 0.6;
    for (const a of [0.1, 0.6]) { if (!o) p[2].rect(x + s * a, y0 + t, m, e); if (!u) p[2].rect(x + s * a, y1 - t - e, m, e); if (!l) p[2].rect(x0 + t, y + s * a, e, m); if (!r) p[2].rect(x1 - t - e, y + s * a, e, m); }
  }
  g.fillStyle = rgb([112, 86, 58], 0.85); g.fill(pit); if (any) { g.strokeStyle = rgb([30, 44, 58]); g.lineWidth = lw * 1.8; g.stroke(moat); g.fillStyle = rgb([84, 129, 160]); g.fill(moat); if (nah) { const f = new Path2D(); for (let i = 0; i < S; i++) if (w.moat[i] === 2 && hash2(i % N, (i / N) | 0, 5) > 0.55) { const x = (i % N + 0.15) * s, y = (((i / N) | 0) + 0.25 + 0.5 * hash2(i, 3, 6)) * s; f.moveTo(x, y); f.quadraticCurveTo(x + s * 0.3, y - s * 0.22, x + s * 0.62, y); } g.strokeStyle = rgb([190, 212, 218], 0.75); g.lineWidth = Math.max(0.6, s * 0.08); g.stroke(f); } }
  const B = w.blds.filter(b => !hide?.(b)).sort((a, b) => a.z + a.d - b.z - b.d), own = b => (b.pl >= 0 ? col(b.pl) : b.pl === -1 ? [186, 140, 74] : [134, 44, 34]); for (const b of B) if (FIELD.has(b.t)) field(g, b.x * s, b.z * s, b.w * s, b.d * s, b.t, own(b), lw, s);
  if (pn) { g.strokeStyle = rgb(INK); g.lineWidth = lw * 1.2; g.stroke(pal); g.fillStyle = rgb([156, 108, 60]); g.fill(pal); }
  const drop = lw * 1.5, shade = f => { g.fillStyle = rgb([24, 17, 13], 0.34); g.save(); g.translate(drop, drop); f(); g.restore(); };
  for (const [id, p] of L) { const c = id >= 0 ? col(id) : [120, 116, 108]; shade(() => g.fill(p[0])); g.fillStyle = rgb(mix(INK, c, 0.16)); g.fill(p[0]); g.fillStyle = rgb(mix(STONE, c, nah ? 0.62 : 0.5)); g.fill(p[1]); if (nah) { g.fillStyle = rgb(STONE); g.fill(p[2]); } }
  for (const b of B) {
    const d = BLD[b.t], t = b.t, x = b.x * s, y = b.z * s, W = b.w * s, H = b.d * s, c = own(b); if (FIELD.has(t) || b.att || d.trap) continue; const a = b.prog < 1; if (a) g.globalAlpha = 0.55 + 0.35 * b.prog;
    if (mini && (t === 'keep' || t === 'hamlet' || t === 'camp' || t === 'siegetent')) {
      const k = Math.max(mini.px, W / (t === 'keep' ? 10 : t === 'siegetent' ? 7 : 11));
      ortZeichen(g, t, b.cx * s, b.cz * s, k, b.pl < 0 ? null : c);
      if (!mini.zeichen?.has(t) || b.pl === mini.me) mini.zeichen?.set(t, b.pl < 0 ? null : c);
    } else if (mini && d.gate) {
      const frei = w.nav.pass(w.idx(b.cx, b.cz), mini.me);
      durchfahrt(g, b.cx * s, b.cz * s, W, H, mini.px, b.rot & 1, frei, c);
      mini.zeichen?.set(frei ? 'gate' : 'zu', c);
    } else if (t === 'keep') keep(g, b, s, c, lw); else if (t === 'hamlet') hamlet(g, b.cx, b.cz, s, b.pl >= 0 ? c : [176, 104, 62], lw); else if (t === 'camp' || t === 'siegetent') tents(g, b.cx, b.cz, t === 'camp' ? s : s * 0.8, lw);
    else if (d.tower) tower(g, x, y, W, H, s, c, lw, t === 'towerRd' || t === 'towerGr', nah, shade); else if (d.gate) gate(g, x, y, W, H, s, c, lw, b.rot & 1, nah, shade);
    else if (t === 'bridge' || t === 'stairs') planks(g, x, y, W, H, lw, W < H); else house(g, x, y, W, H, roof(c, d.cat), lw);
    if (a) g.globalAlpha = 1;
  }
  for (const f of w.fires || []) { const x = f.x * s, y = f.z * s, r = Math.max(1.6, s * 0.62); for (const [q, c] of [[1.5, [120, 30, 14, 0.5]], [1, [226, 104, 30, 0.9]], [0.5, [255, 214, 110, 0.95]]]) { g.fillStyle = rgb(c, c[3]); g.beginPath(); g.moveTo(x, y - r * q * 1.5); g.quadraticCurveTo(x + r * q, y, x, y + r * q * 0.8); g.quadraticCurveTo(x - r * q, y, x, y - r * q * 1.5); g.fill(); } }
}
function planks(g, x, y, w, h, lw, up) { g.fillStyle = rgb(INK); g.fillRect(x, y, w, h); g.fillStyle = rgb([168, 122, 74]); g.fillRect(x + lw * 0.6, y + lw * 0.6, w - lw * 1.2, h - lw * 1.2); g.strokeStyle = rgb(INK, 0.55); g.lineWidth = lw * 0.5; g.beginPath(); const l = up ? h : w, k = Math.max(2.4, lw * 2.2); for (let a = k; a < l - 1; a += k) if (up) { g.moveTo(x, y + a); g.lineTo(x + w, y + a); } else { g.moveTo(x + a, y); g.lineTo(x + a, y + h); } g.stroke(); }
function tower(g, x, y, w, h, s, c, lw, round, nah, shade) { // Turm mit Zinnenkranz und Fahne in Spielerfarbe
  const e = Math.max(0.6, s * 0.24), X = x - e, Y = y - e, V = w + 2 * e, U = h + 2 * e, r = V / 2, path = q => { g.beginPath(); if (round) g.arc(X + r, Y + U / 2, r - q, 0, TAU); else g.rect(X + q, Y + q, V - 2 * q, U - 2 * q); }; shade(() => { path(0); g.fill(); }); g.fillStyle = rgb(INK); path(0); g.fill();
  if (nah) { const q = s * 0.36, z = Math.max(0.5, s * 0.07); g.strokeStyle = rgb(STONE); g.lineWidth = q - z; g.lineCap = 'butt'; const l = round ? TAU * (r - q / 2 - z / 2) : 2 * (V + U - 2 * q - 2 * z), k = l / Math.max(8, Math.round(l / (s * 0.56))); g.setLineDash([k * 0.6, k * 0.4]); path(q / 2 + z / 2); g.stroke(); g.setLineDash([]); g.fillStyle = rgb(mix(STONE, c, 0.3)); path(q + z * 0.6); g.fill(); } else { g.fillStyle = rgb(mix(STONE, c, 0.1)); path(lw * 1.05); g.fill(); }
  g.fillStyle = rgb(mix(c, INK, 0.45)); path(V * 0.29); g.fill(); g.fillStyle = rgb(mix(c, [255, 246, 222], 0.12)); path(V * 0.29 + lw * 0.6); g.fill();
}
function gate(g, x, y, w, h, s, c, lw, quer, nah, shade) { // Torhaus: zwei Flankentuerme, dazwischen die dunkle Durchfahrt
  const e = Math.max(0.6, s * 0.28), X = x - e, Y = y - e, V = w + 2 * e, U = h + 2 * e, l = quer ? U : V, f = l * 0.36; shade(() => g.fillRect(X, Y, V, U)); g.fillStyle = rgb(INK); g.fillRect(X, Y, V, U); g.fillStyle = rgb([92, 62, 38]); const b = lw * 0.9; if (quer) g.fillRect(X + b, Y + f + b * 0.4, V - 2 * b, U - 2 * f - b * 0.8); else g.fillRect(X + f + b * 0.4, Y + b, V - 2 * f - b * 0.8, U - 2 * b);
  if (nah) { g.strokeStyle = rgb(INK, 0.8); g.lineWidth = lw * 0.6; g.beginPath(); for (let k = 1; k < 4; k++) { const q = f + (l - 2 * f) * k / 4; if (quer) { g.moveTo(X, Y + q); g.lineTo(X + V, Y + q); } else { g.moveTo(X + q, Y); g.lineTo(X + q, Y + U); } } g.stroke(); }
  for (const k of [0, 1]) { const [a, q, A, Q] = quer ? [X, Y + k * (U - f), V, f] : [X + k * (V - f), Y, f, U]; g.fillStyle = rgb(STONE); g.fillRect(a + b, q + b, A - 2 * b, Q - 2 * b); const m = Math.min(A, Q) * 0.3; g.fillStyle = rgb(c); g.fillRect(a + m, q + m, A - 2 * m, Q - 2 * m); }
}
// Truppen: Punkte, Burgherren als Rauten, Belagerungsgeraet als kleine Draufsicht in Fahrtrichtung
const GER = { ram: [1.1, 2.1], belfry: [1.75, 1.75], catapult: [1.25, 1.75], trebuchet: [1.6, 2.5], ballista: [1.2, 1.6], shield: [1.9, 0.5] };
function troops(g, w, s, n, lw, col) {
  const r = Math.max(1.3, Math.min(2.5, n / 280), s * 0.27), b = Math.max(0.7, Math.min(lw, r * 0.4)), hell = c => mix(c, [255, 255, 255], 0.2), nah = s > 4.4;
  for (const u of w.units) if (u.mil && u.cw && !u.under && u.hp > 0) engine(g, u, s, r, b, hell(u.pl >= 0 ? col(u.pl) : [70, 30, 24]));
  const by = new Map(), flush = () => { for (const [pl, [a, c]] of by) { g.fillStyle = rgb(INK); g.fill(a); g.fillStyle = rgb(hell(pl >= 0 ? col(pl) : [70, 30, 24])); g.fill(c); } by.clear(); }; let z0 = -9; // von nahem reihenweise von hinten nach vorn, damit jeder Kopf seinen Rand behaelt
  for (const u of nah ? [...w.units].sort((p, q) => p.z - q.z) : w.units) { if (!u.mil || u.cw || u.under || u.hp <= 0 || (u.crew && w.unit(u.crew)?.cw)) continue; if (nah && u.z > z0 + 0.45) { flush(); z0 = u.z; } let p = by.get(u.pl); if (!p) by.set(u.pl, p = [new Path2D(), new Path2D()]); const x = u.x * s, y = u.z * s, dot = (P, k) => { if (u.u === 'lord') { k *= 1.9; P.moveTo(x, y - k); P.lineTo(x + k, y); P.lineTo(x, y + k); P.lineTo(x - k, y); P.closePath(); } else { P.moveTo(x + k, y); P.arc(x, y, k, 0, TAU); } }; dot(p[0], r + b * 0.8); dot(p[1], r); }
  flush();
}
function engine(g, u, s, r, b, c) {
  const [w, l] = GER[u.u] || [1.2, 1.6], k = Math.max(s * 0.95, r * 1.2), W = w * k, H = l * k, HOLZ = [170, 122, 72]; g.save(); g.translate(u.x * s, u.z * s); g.rotate(-(u.yaw || 0)); g.fillStyle = rgb([24, 17, 13], 0.3); g.fillRect(-W / 2 + b, -H / 2 + b, W + b, H + b);
  g.fillStyle = rgb(INK); for (const z of [-0.32, 0.32]) g.fillRect(-W / 2 - k * 0.24, z * H - k * 0.24, W + k * 0.48, k * 0.48); g.fillRect(-W / 2 - b * 0.7, -H / 2 - b * 0.7, W + b * 1.4, H + b * 1.4); g.fillStyle = rgb(HOLZ); g.fillRect(-W / 2, -H / 2, W, H); // Raeder und Rahmen
  if (u.u === 'ram') { g.fillStyle = rgb(mix(HOLZ, INK, 0.35)); g.fillRect(0, -H / 2, W / 2, H); g.fillStyle = rgb(INK); g.fillRect(-k * 0.17, H / 2 - b, k * 0.34, k * 0.75); } else if (u.u === 'belfry') { g.strokeStyle = rgb(INK, 0.8); g.lineWidth = b * 0.7; g.beginPath(); g.moveTo(-W / 2, -H / 2); g.lineTo(W / 2, H / 2); g.moveTo(W / 2, -H / 2); g.lineTo(-W / 2, H / 2); g.stroke(); g.fillStyle = rgb(INK); g.fillRect(-W * 0.36, H / 2 - b, W * 0.72, k * 0.4); } else { g.fillStyle = rgb(INK); g.fillRect(-W / 2 + b, -H / 2 + b, W - 2 * b, H - 2 * b); g.fillStyle = rgb(HOLZ); g.fillRect(-b * 0.9, -H * 0.62, b * 1.8, H * 1.05); g.beginPath(); g.arc(0, -H * 0.56, k * 0.3, 0, TAU); g.fill(); g.fillRect(-W / 2, -b * 0.7, W, b * 1.4); }
  g.fillStyle = rgb(c); g.beginPath(); g.arc(0, u.u === 'ram' || u.u === 'belfry' ? 0 : H * 0.22, k * 0.36, 0, TAU); g.fill(); g.strokeStyle = rgb(INK); g.lineWidth = b * 0.6; g.stroke(); g.restore();
}
// Wappenschild mit Startnummer
function shield(g, x, y, r, c, t) { g.save(); g.translate(x, y); const p = k => { g.beginPath(); g.moveTo(-r * k, -r * k); g.lineTo(r * k, -r * k); g.lineTo(r * k, r * 0.15 * k); g.quadraticCurveTo(r * 0.9 * k, r * 0.95 * k, 0, r * 1.38 * k); g.quadraticCurveTo(-r * 0.9 * k, r * 0.95 * k, -r * k, r * 0.15 * k); g.closePath(); }; g.shadowColor = 'rgba(20,12,8,.5)'; g.shadowBlur = r * 0.4; g.shadowOffsetX = g.shadowOffsetY = r * 0.14; g.fillStyle = '#1d1712'; p(1); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = '#ecdfc4'; p(0.9); g.fill(); g.fillStyle = rgb(c); p(0.76); g.fill(); g.fillStyle = '#fff6df'; g.font = `700 ${Math.round(r * 1.25)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, r * 0.1); g.restore(); }

// o.schnee: verschneites Land, für Kapitel, die ganz im Winter spielen
export function drawMap(ctx, src, o = {}) {
  const w = src.map ? src : null, map = w ? w.map : src, N = map.N, size = o.size || ctx.canvas.width, k = ctx.getTransform?.().a || 1, n = Math.max(48, Math.min(2048, Math.round(size * k))), I = image(map, map.h, n, o.mini ? w?.nav?.fixed : undefined, !!o.schnee), wood = woods(I, w ? w.trees : map.trees || [], n, N), P = Array.isArray(o.players) ? o.players.map(c => (typeof c === 'string' ? hex(c) : c)) : null;
  const col = p => P?.[p] || hex(w ? teamHex(w.pl[p]?.color ?? p) : TEAM[p % TEAM.length].hex); ctx.save(); if (k !== 1 || n !== size) ctx.scale(size / n, size / n); ctx.drawImage(I.c, 0, 0); ctx.drawImage(wood, 0, 0); const s = n / N, lw = Math.max(0.8, n / 640);
  if (!o.base) {
    if (w) {
      // Vergrößerte Zeichen dürfen auch am Nebelrand keinen unbekannten Ort verraten.
      const fog = o.mini && o.fog?.length === N * N ? o.fog : null;
      const hide = fog ? b => !fog[w.idx(b.cx, b.cz)] || o.hide?.(b) : o.hide;
      castles(ctx, w, n, col, hide, o.mini);
    } else { for (const q of map.sites || []) hamlet(ctx, q.x, q.z, s, [176, 104, 62], lw); for (const q of map.camps || []) tents(ctx, q.x, q.z, s, lw); if (o.players) (map.starts || []).forEach((q, i) => shield(ctx, q.x * s, q.z * s, Math.max(7, n / 44), col(i), String(i + 1))); }
    if (o.blips === true && w) troops(ctx, w, s, n, lw, col);
    else if (Array.isArray(o.blips)) for (const b of o.blips) { ctx.fillStyle = rgb(INK); ctx.beginPath(); ctx.arc(b.x * s, b.z * s, (b.r || 1) * s + lw, 0, TAU); ctx.fill(); ctx.fillStyle = b.c || '#b23a24'; ctx.beginPath(); ctx.arc(b.x * s, b.z * s, (b.r || 1) * s, 0, TAU); ctx.fill(); }
  }
  if (o.fog && o.fog.length === N * N) { ctx.fillStyle = rgb(PAPER); for (let z = 0; z < N; z++) for (let x = 0, a = -1; x <= N; x++) { const f = x < N && !o.fog[z * N + x]; if (f && a < 0) a = x; if (!f && a >= 0) { ctx.fillRect(a * s, z * s, (x - a) * s + 0.5, s + 0.5); a = -1; } } }
  ctx.restore();
}
