// Spiegelbild der Ufer im Wasser: Eine kleine Höhenkarte (ein Punkt je Kachel) merkt sich, wie hoch Kronen, Mauern, Häuser und Böschungen stehen und woraus sie sind.
// Der Wasserspiegel verfolgt darin seinen Spiegelstrahl mit wenigen Schritten. So stehen Waldrand und Burg im Teich, ohne die Szene ein zweites Mal zu zeichnen.
// Dazu die Ringe der Regentropfen als kleine kachelbare Tafel.
import * as THREE from '../../lib/three.webgpu.js';
import { If, texture, vec2, vec3, vec4, float, mix, smoothstep, clamp, max, fract, sin, exp, length } from '../../lib/three.tsl.js';
import { U } from './atmos.js';
import { SEASON, WATER_Y } from './terrain.js';
import { hash2 } from '../core/rng.js';

const HOCH = 16, WEIT = 17; // größte gemerkte Höhe über dem Wasser, Reichweite des Strahls in Kacheln
const BAUM = [[13, 2.3, 0], [10, 3.4, 1], [10, 2.1, 1], [11.5, 2.8, 0.25], [9.4, 4.2, 1], [12.4, 2.0, 0.5]]; // Höhe, Kronenradius und Laubanteil je Baumart, wie in flora.js
const BAU = { keep: 9, church: 7, minster: 9, towerRd: 7, towerSq: 7, towerGr: 9, gate1: 5, gate2: 6, turret: 6, mill: 6, bridge: 0, moat: 0, wheat: 0.6, hopyard: 2, garden: 0.5, orchard: 2.5, cabbage: 0.4, pond: 0, pit: 0 };

export class Uferspiegel {
  constructor(land, world) {
    this.land = land; this.world = world; const E = land.E; this.daten = new Uint8Array(E * E * 4); this.tex = new THREE.DataTexture(this.daten, E, E); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.sig = NaN; this.baum = 0; this.alt = 0; this.uhr = 0; this.hoehe = -1;
  }
  // Kacheln, von denen aus man im Wasser etwas sehen kann
  _nahe() {
    const { E, C, h } = this.land, n = this.nah ||= new Uint8Array(E * E), z = new Uint8Array(E * E); n.fill(0); let da = false;
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) { const o = j * C + i; if (Math.min(h[o], h[o + 1], h[o + C], h[o + C + 1]) < WATER_Y) { z[j * E + i] = 1; da = true; } }
    this.nass = da; if (!da) return; // Umkreis als Quadrat, erst Zeilen, dann Spalten
    const zug = (von, nach, schritt, quer) => { for (let q = 0; q < E; q++) { let bis = -1; for (let p = 0; p < E; p++) { const k = q * quer + p * schritt; if (von[k]) bis = p + WEIT; if (p <= bis) nach[k] = 1; } bis = E; for (let p = E - 1; p >= 0; p--) { const k = q * quer + p * schritt; if (von[k]) bis = p - WEIT; if (p >= bis) nach[k] = 1; } } };
    const t = new Uint8Array(E * E); zug(z, t, 1, E); zug(t, n, E, 1);
  }
  // Zwei Merkzahlen: Gelände, Mauern und Häuser gelten sofort, Bäume höchstens alle zwölf Sekunden, und nur die, die man vom Wasser aus sieht. Im Wald wächst immer irgendeiner: Sonst entstünde die ganze Karte alle 2,5 Sekunden neu
  _fest() { const w = this.world, { wk, top } = w; let s = this.land.hVersion * 7; if (wk && top) for (let i = 0; i < wk.length; i++) if (wk[i]) s = (s * 31 + i + top[i] * 64) | 0; for (const b of w.blds || []) if (b && b.x !== undefined) s = (s * 31 + b.x * 517 + b.z * 3 + (b.w || 1) * 7 + b.id) | 0; return s; }
  _wald() { const { E, M } = this.land, nah = this.nah; let s = 0; for (const L of [this.world.trees, this.land.extraTrees]) if (L) for (const t of L) if (t.st !== 2 && nah[(t.z + M | 0) * E + (t.x + M | 0)]) s = (s * 31 + 2 + ((t.g ?? 1) * 6 | 0)) | 0; return s; }
  update(dt) {
    this.uhr -= dt; this.alt += dt; if (this.uhr > 0) return; this.uhr = 2.5; if (this.hoehe !== this.land.hVersion) { this.hoehe = this.land.hVersion; this._nahe(); this.sig = NaN; } if (!this.nass) return;
    const f = this._fest(), b = this.alt < 12 && this.sig === f ? this.baum : this._wald(); if (f !== this.sig || b !== this.baum) { this.sig = f; this.baum = b; this.alt = 0; this._bauen(); }
  }
  _bauen() {
    const L = this.land, w = this.world, { E, C, M, N, h } = L, d = this.daten, nah = this.nah;
    for (let o = 0; o < E * E; o++) { const k = o * 4; if (!nah[o]) { d[k + 3] = 0; continue; } const p = ((o / E) | 0) * C + o % E; d[k] = 0; d[k + 1] = 0; d[k + 2] = 255; d[k + 3] = Math.min(255, Math.max(0, (h[p] + h[p + C + 1]) / 2 - WATER_Y) * 255 / HOCH); }
    const setz = (i, j, y, laub, stein, gras) => { if (i < 0 || j < 0 || i >= E || j >= E) return; const o = j * E + i, k = o * 4, v = (y - WATER_Y) * 255 / HOCH; if (!nah[o] || v <= d[k + 3]) return; d[k] = laub * 255; d[k + 1] = stein * 255; d[k + 2] = gras * 255; d[k + 3] = Math.min(255, v); };
    const baum = t => {
      if (t.st === 2) return; const [H, R, laub] = BAUM[t.k | 0] || BAUM[1], g = (t.g ?? 1) * (t.s || 1), u = t.x + M, v = t.z + M, o = (v | 0) * E + (u | 0); if (!(u >= 0 && v >= 0 && u < E && v < E) || !nah[o]) return; const y = L.heightAt(t.x, t.z), r = R * g + 0.4;
      for (let j = Math.floor(v - r); j <= v + r; j++) for (let i = Math.floor(u - r); i <= u + r; i++) { const e = Math.hypot(i + 0.5 - u, j + 0.5 - v) / r; if (e < 1) setz(i, j, y + H * g * (laub > 0.4 ? Math.sqrt(1 - e * e) * 0.45 + 0.55 : 1 - 0.72 * e) * (0.9 + 0.2 * hash2(i, j, 3)), laub, 0, 0); }
    };
    for (const t of w.trees || []) baum(t); for (const t of L.extraTrees || []) baum(t);
    if (w.wk && w.top) for (let i = 0; i < N * N; i++) if (w.wk[i]) setz(i % N + M, ((i / N) | 0) + M, w.top[i] + 0.3, 0, 1, 0);
    if (w.blds) for (const b of w.blds) if (b && b.x !== undefined) { const H = BAU[b.t] ?? Math.min(5, 1.6 + 0.7 * Math.min(b.w || 1, b.d || 1)); if (H) for (let j = 0; j < (b.d || 1); j++) for (let i = 0; i < (b.w || 1); i++) { const r = Math.min(i, j, b.w - 1 - i, b.d - 1 - j); setz(b.x + i + M, b.z + j + M, (b.y ?? L.heightAt(b.cx ?? b.x, b.cz ?? b.z)) + H * (r ? 1 : 0.75), 0, H > 5 ? 1 : 0.75, 0); } }
    this.tex.needsUpdate = true;
  }
  // Farbe und Deckung dessen, was der Spiegelstrahl trifft. ort = Weltstelle, rd = Spiegelrichtung (nach oben), xyz = Farbe, w = Deckung
  strahl(ort, rd) {
    const { E, M } = this.land, K = texture(this.tex), quer = max(length(rd.xz), 0.05).toVar(), rh = rd.xz.div(quer).div(E).toVar(), steil = max(rd.y, 0.02).div(quer).toVar(), uv0 = ort.add(M).div(E).toVar();
    const licht = U.skyHor.mul(0.42).add(U.sunCol.mul(U.night.mul(-0.86).add(1)).mul(0.62)).toVar();
    const laubF = mix(mix(vec3(0.052, 0.070, 0.024), vec3(0.150, 0.066, 0.022), SEASON.autumn), vec3(0.070, 0.058, 0.048), SEASON.bare).toVar(), nadelF = vec3(0.020, 0.036, 0.020), steinF = vec3(0.250, 0.222, 0.180), grasF = mix(vec3(0.070, 0.080, 0.032), vec3(0.6, 0.66, 0.74), U.snow);
    // Verglichen wird etwas vor der Probe (0,86), sonst blitzt zwischen zwei Schritten Himmel durch geschlossene Kronen
    const f = vec3(0).toVar(), deck = float(0).toVar();
    If(uv0.x.greaterThan(0).and(uv0.x.lessThan(1)).and(uv0.y.greaterThan(0)).and(uv0.y.lessThan(1)), () => {
      for (const s of [1.1, 3.1, 6.2, 11]) {
        const q = K.sample(uv0.add(rh.mul(s))).level(0).toVar(), oben = q.w.mul(HOCH).toVar(), y = steil.mul(s * 0.86).toVar(), t = smoothstep(-0.5, 2.8, oben.sub(y)).mul(deck.oneMinus()).toVar();
        f.addAssign(mix(mix(mix(nadelF, laubF, q.x), steinF, q.y), grasF, q.z).mul(smoothstep(-0.25, 0.95, y.div(max(oben, 0.3)))).mul(t)); deck.addAssign(t);
      }
    });
    return vec4(f.mul(licht), deck);
  }
  dispose() { this.tex.dispose(); }
}

// ---------- Regentropfen ----------
let _ring = null;
// rg = Richtung vom Einschlag weg, b = Abstand (0 Mitte bis 1 Rand), a = Zeitpunkt des Tropfens
function ringTafel() {
  if (_ring) return _ring; const S = 128, Z = 8, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S * Z, v = y / S * Z, i = Math.floor(u), j = Math.floor(v), mx = i + 0.5 + (hash2(i, j, 5) - 0.5) * 0.3, my = j + 0.5 + (hash2(i, j, 6) - 0.5) * 0.3, a = u - mx, b = v - my, l = Math.hypot(a, b), o = (y * S + x) * 4;
    d[o] = 127.5 + 127 * a / (l || 1); d[o + 1] = 127.5 + 127 * b / (l || 1); d[o + 2] = Math.min(255, l / 0.35 * 255); d[o + 3] = hash2(i, j, 7) * 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return (_ring = t);
}
// Neigung der Oberfläche durch Tropfenringe, zwei Lagen. zeit in Sekunden
export function tropfen(xz, zeit) {
  const T = texture(ringTafel()), lage = (mass, versatz, takt) => { const q = T.sample(xz.mul(mass / 8).add(versatz)).level(0).toVar(), alter = fract(zeit.mul(takt).add(q.w)).toVar(), r = q.z.sub(alter).toVar(); return q.xy.sub(0.5).mul(2).mul(sin(r.mul(26)).mul(exp(r.mul(r).mul(-60)))).mul(alter.oneMinus()).mul(smoothstep(1, 0.8, q.z)); };
  return lage(1.15, vec2(0.13, 0.41), 1.1).add(lage(1.75, vec2(0.61, 0.27), 1.45));
}
