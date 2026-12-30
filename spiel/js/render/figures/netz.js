// Lader für gebackene Figuren (assets/figuren/*.mkf, geschrieben von tools/figurbau.mjs). Ein Paket enthält beliebig viele Netze mit je vier Detailstufen.
//   await ladePaket('1200')              einmal je Epoche, hinter dem Ladebildschirm
//   geometrie(netz('swordsman'), 0)      sofort, dasselbe Eckenformat wie FigMesher.toGeometry() in mesh.js. netz() gibt null, wenn es die Figur nicht gebacken gibt
import * as THREE from '../../../lib/three.webgpu.js';
import { LAY, LAY_SCALE } from '../textures.js';
import { STOFF as S } from './stoffe.js';

const PAKETE = new Map(), NETZE = new Map();

// ---------- Datei lesen: Kopf (JSON), dann je Netz und Stufe die Werte als Unterschiede zum Vorgänger, zerlegt in Bytes ----------
export function lies(buf) {
  const v = new DataView(buf), k = v.getUint32(0, true), kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, k))), by = new Uint8Array(buf, 4 + k); let p = 0;
  const kurz = (n, vor) => { const a = new Int32Array(n), lo = p, hi = p + n; p += 2 * n; let s = 0; for (let i = 0; i < n; i++) { const z = by[lo + i] | by[hi + i] << 8, d = z >>> 1 ^ -(z & 1); a[i] = vor ? s = s + d << 16 >> 16 : d; } return a; }, byte = n => { const a = new Uint8Array(n); let s = 0; for (let i = 0; i < n; i++) a[i] = s = s + by[p + i] & 255; p += n; return a; };
  for (const N of kopf.netze) for (const S of N.stufen) {
    const n = S.n, f = new Float32Array(n * 8), u = new Uint8Array(n * 12), q = S.q, o = S.o;
    for (let c = 0; c < 3; c++) { const a = kurz(n, true); for (let i = 0; i < n; i++) f[8 * i + c] = o[c] + a[i] * q; }
    const x = kurz(n, true), y = kurz(n, true); for (let i = 0; i < n; i++) { let a = x[i] / 511, b = y[i] / 511; const c = 1 - Math.abs(a) - Math.abs(b), t = c < 0 ? -c : 0; a += a > 0 ? -t : t; b += b > 0 ? -t : t; const l = 1 / Math.hypot(a, b, c); f[8 * i + 3] = a * l; f[8 * i + 4] = b * l; f[8 * i + 5] = c * l; }
    for (let c = 6; c < 8; c++) { const a = kurz(n, true); for (let i = 0; i < n; i++) f[8 * i + c] = a[i] / (S.uv || 16384); }
    for (let c = 0; c < 12; c++) { const a = byte(n); for (let i = 0; i < n; i++) u[12 * i + c] = a[i]; }
    const m = S.m * 3, d = kurz(m, false), idx = new Uint16Array(m); let h = 0; for (let i = 0; i < m; i++) { const c = d[i]; idx[i] = h - c; if (c === 0) h++; } S.f = f; S.u = u; S.idx = idx;
  }
  return kopf;
}
async function hole(name) {
  const a = await fetch(new URL(`../../../assets/figuren/${name}.mkf`, import.meta.url)); if (!a.ok) throw new Error(`Figurenpaket ${name}: ${a.status}`);
  return lies(await new Response(a.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
}
export function ladePaket(name) { if (!PAKETE.has(name)) PAKETE.set(name, hole(name).then(k => { for (const N of k.netze) NETZE.set(N.name, N); return k; }).catch(e => { PAKETE.delete(name); throw e; })); return PAKETE.get(name); }
export const netz = name => NETZE.get(name) || null;
// Einzelnes Netz einer Testdatei
export const ladeNetz = async (datei, name) => { const k = await ladePaket(datei); return name ? k.netze.find(N => N.name === name) : k.netze[0]; };

export function geometrie(N, stufe = 0) {
  const S = N.stufen[Math.min(stufe, N.stufen.length - 1)], g = new THREE.InstancedBufferGeometry(), fb = new THREE.InterleavedBuffer(S.f, 8), ub = new THREE.InterleavedBuffer(S.u, 12), A = (b, s, o, nn) => new THREE.InterleavedBufferAttribute(b, s, o, nn);
  g.setAttribute('position', A(fb, 3, 0)); g.setAttribute('normal', A(fb, 3, 3)); g.setAttribute('uv', A(fb, 2, 6)); g.setAttribute('fcol', A(ub, 4, 0, true)); g.setAttribute('fskin', A(ub, 4, 4, true)); g.setAttribute('faux', A(ub, 4, 8, true));
  g.setIndex(new THREE.BufferAttribute(S.idx, 1)); g.instanceCount = 0; return g;
}

// Fürs Spiel: Stoffnummer → Lage der heutigen Texturreihe, uv von Einheiten auf deren Kachelweite. Kommt der eigene Stoffstapel, ändert sich nur diese Tabelle
const LAGE = { [S.HAUT]: LAY.PLAIN, [S.WOLLE]: LAY.CLOTH, [S.LEINEN]: LAY.CLOTH, [S.LEDER]: LAY.PLAIN, [S.HOLZ]: LAY.TIMBER, [S.KETTE]: LAY.METAL, [S.STAHL]: LAY.METAL, [S.EISEN]: LAY.METAL, [S.MESSING]: LAY.METAL, [S.HAAR]: LAY.PLAIN, [S.STEPP]: LAY.CLOTH, [S.FELL]: LAY.PLAIN };
export function spielnetz(N) {
  return N.spiel ||= N.stufen.map(({ f, u, idx }) => { f = f.slice(); u = u.slice(); for (let i = 0; i < f.length / 8; i++) { const l = LAGE[u[12 * i + 8]] ?? LAY.PLAIN, k = 1 / LAY_SCALE[l]; f[8 * i + 6] *= k; f[8 * i + 7] *= k; u[12 * i + 8] = l; } return { f, u, idx }; });
}
// Alle Figuren eines Pakets ins Spiel hängen: setze = setzeNetze aus js/render/figures.js. Fehlt oder klemmt die Datei, bleiben die alten Netze stehen
export async function einhaengen(paket, setze) { try { const k = await ladePaket(paket); for (const N of k.netze) setze(N.name, spielnetz(N)); return k.netze.map(N => N.name); } catch (e) { console.warn('Figurenpaket ' + paket + ' fehlt, es bleibt bei den alten Netzen:', e.message); return []; } }
