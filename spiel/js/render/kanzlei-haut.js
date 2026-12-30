// Kleine Lasuren auf der ruhenden Haut. +x zeigt zur linken Schläfe,
// +y läuft ab Augenhöhe nach unten. Ein Strich von 1 entspricht 0,001
// im Figurenmodell. Blick, Blinzeln und Brauen bewegen die Haut weiter.
import { CanvasTexture } from '../../lib/three.webgpu.js';
import { hash2 } from '../core/rng.js';
import { B } from './figures/gelenke.js';
import { STOFF } from './figures/stoffe.js';

const names = ['peasant@korbinian', 'peasantF@mechthild', 'lord@jung', 'lord@jung-f'];
export function paintFace(name) {
  const who = names.indexOf(name);
  if (who < 0 || typeof document === 'undefined') return;
  const paper = document.createElement('canvas');
  paper.width = paper.height = 512;
  const c = paper.getContext('2d');
  c.setTransform(4, 0, 0, 4, 256, 256);
  c.fillStyle = '#c8c8c8'; c.fillRect(-64, -64, 128, 128);
  const old = who === 0, clerk = who === 1;
  const age = [1, 0.64, 0.21, 0.16][who];
  const eye = [17.4, 18.4, 17.8, 18.6][who];
  const lip = [42.4, 40, 41.2, 40.4][who];
  let seed = 0;
  const rand = () => hash2(who, ++seed, 1251);
  function wash(x, y, w, h, color, alpha) {
    c.save(); c.translate(x, y); c.scale(w, h);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color); g.addColorStop(1, color + '00');
    c.globalAlpha = alpha; c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function line(color, alpha, width, x, y, a, b, u, v) {
    c.strokeStyle = color; c.globalAlpha = alpha; c.lineWidth = width;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(a, b, u, v); c.stroke();
  }
  c.lineCap = 'round';
  wash(0, -22, 39, 19, '#dfc5a5', 0.47);
  wash(0, 24, 11, 10, '#d1493b', old ? 0.46 : 0.31);
  wash(-1, 13, 4.5, 16, '#fff3d9', 0.32);
  wash(0, 29, 11, 5, '#713a3c', 0.4);
  wash(0, lip - 1, 15, 5, '#a02c30', 0.6);
  wash(0, lip + 2.7, 11, 3.25, '#dd6968', 0.71);
  wash(0, lip + 6.6, 12, 3.6, '#755053', 0.37);
  wash(0, 54, 15, 6, '#f4c2b9', 0.46);
  const umber = '#5c2e24', edge = '#fff1cb';
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1);
    wash(32, 18, 19, 21, '#be5540', 0.16 + age * 0.1);
    wash(24, 14, 15, 8, '#eb8d77', 0.39);
    wash(33, 35, 18, 20, '#847977', 0.32);
    wash(38, -7, 14, 30, '#977c69', 0.38);
    wash(eye, 4, 14, 8, '#75494f', 0.16 + 0.14 * age);
    wash(eye - 2, -3, 17, 8, '#5c3933', 0.40);
    wash(eye + 1, -8, 14, 4.7, '#c07a50', 0.34);
    wash(eye, -2.35, 11.6, 2.55, '#492422', 0.39);
    wash(eye - 7, 1.8, 4.8, 4.9, '#833224', 0.5);
    wash(eye, 4.2, 9.2, 1.1, edge, 0.36);
    wash(8, 18, 5, 12, '#884c47', 0.27);
    wash(12, lip, 3, 4, '#631c10', 0.28);
    // Doppelkonturen an den unteren Lidern und um die Mundwinkel.
    for (const [x, y, a, b, u, v, strength] of [
      [10, 3.3, 16, 8.6, 26, 3.1, 0.34], [12, 6, 19, 11, 25, 6, 0.20],
      [9, 24.6, 15.2, 30, 17, 39.5, 0.24], [12.4, lip, 14, 44, 13, 46, 0.22],
      [26, 2, 29, 2.9, 33, 6, 0.18], [27, 1.5, 30, 1.4, 33, 2.4, 0.14],
      [4.1, -11, 2, -14, 4.8, -20.6, 0.26],
    ]) {
      const w = 0.72 + rand() * 0.43, k = age * strength;
      line(edge, k * 0.67, w, x + 0.65, y + 0.8, a + 1, b + 0.8, u, v);
      line(umber, k, w, x, y, a, b, u, v);
      line(umber, k * 0.3, w * 2.5, x, y, a, b, u, v);
    }
    // Jede Braue hat einen eigenen Ansatz und auslaufende Härchen.
    const delta = (side === 1 ? 0.46 : -0.46) * (clerk ? -1 : 1);
    const dye = old ? '#563829' : clerk ? '#4f3027' : '#361c16';
    const browY = t => -8.6 - 2.1 * Math.sin(t * 3.38) + delta + (old ? 1.5 : 0.3);
    const thick = old ? 4.5 : clerk ? 3.35 : 3.83;
    for (let j = 0; j < 185; j++) {
      const t = rand(), x = 6.45 + 23.8 * t, y = browY(t);
      const h = thick * (0.78 + 0.31 * Math.sin(4.5 * t) - 0.35 * t);
      const length = (0.38 + Math.sqrt(t) * 2.7) * (0.63 + 0.82 * rand());
      const b = y + h * (rand() - 0.3);
      line(dye, 0.32 + rand() * 0.36, 0.26 + rand() * 0.43, x, b,
        x + length * 0.36, b - 1.1, x + length, browY(t + length / 24) - h * (rand() - 0.13));
    }
    for (let j = 0; j < 95; j++) {
      const x = 5 + rand() * 34, y = 9 + rand() * 15 + Math.abs(x - 24) * 0.34;
      const r = 0.24 + rand() ** 2 * 0.85;
      wash(x, y, r, r * 0.86, j % 3 ? '#7c4128' : '#fce0b8', (clerk ? 0.36 : 0.28) * rand());
    }
    c.restore();
  }
  for (let i = 0; i < 3; i++) {
    const y = -18.3 - i * 4.6;
    line(umber, age * 0.12, 0.95, -23 + i * 4, y, -4, y - 2.4, 23 - i * 3, y - 0.5);
    line(edge, age * 0.11, 0.92, -20 + i * 4, y + 1, 0, y - 1.5, 19, y + 0.3);
  }
  // Weiche, malerische Farblasuren statt harscher Hautporen im Nahbereich.
  for (let i = 0; i < 520; i++) {
    const x = rand() * 85 - 42.5, y = rand() * 90 - 36;
    const r = 0.9 + rand() * 3.1;
    wash(x, y, r, 1.1 * r, i % 2 ? '#985540' : '#ffead8', rand() * (old ? 0.13 : 0.09));
  }
  const map = new CanvasTexture(paper);
  map.anisotropy = 4;
  return map;
}

// Die alten Brauen sind getrennte, auf die Stirn gesetzte Dreiecke.
// Entferne nur vollständig im Brauenbereich liegende Inseln. Angewachsene
// Haut am Nasenrücken oder am Lid darf keine Löcher bekommen.
export function uncovered(mesh) {
  const { f, u, idx } = mesh;
  const strip = new Uint8Array(f.length / 8);
  for (let i = 0, j = 0, k = 0; i < strip.length; i++, j += 8, k += 12) {
    if (u[k + 4] !== B.HEAD || u[k + 8] !== STOFF.HAUT) continue;
    const x = Math.abs(f[j]), y = f[j + 1], z = f[j + 2];
    if (x > 0.004 && x < 0.034 && y > 0.8875 && y < 0.899 && z > 0.07) strip[i] = 1;
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      if (strip[a] === strip[b] && strip[b] === strip[c]) continue;
      strip[a] = strip[b] = strip[c] = 0;
      changed = true;
    }
  }
  const triangles = idx.filter(i => !strip[i]);
  return { ...mesh, idx: triangles, m: triangles.length / 3, painted: true };
}
