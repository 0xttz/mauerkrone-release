import { Sphere } from '../../lib/three.webgpu.js';
import { feastTable } from '../core/feast-table.js';
import { LUX } from '../data/goods.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { cheese, fish, ham, loaf } from './models/goods.js';

const oak = { c: P.oak, lay: LAY.TIMBER }, boards = { c: P.tool, lay: LAY.PLANKS, rotUV: true };
const trim = { c: P.red, lay: LAY.CLOTH }, linen = { c: P.white, lay: LAY.CLOTH };
const brass = { c: P.gold, lay: LAY.METAL }, clay = { c: P.brick }, dark = { c: P.dark };
const neutral = [1, 1, 1], top = 0.53;

function pitcher(m, x, y, angle, glaze) {
  m.at(x, y, 0, angle, () => {
    const body = { ...glaze, skip: 't' };
    m.cyl(0, 0, 0, 0.044, 0.069, 0.08, 9, body);
    m.cyl(0, 0.08, 0, 0.069, 0.032, 0.065, 9, body);
    m.cyl(0, 0.145, 0, 0.032, 0.035, 0.04, 9, body);
    m.cyl(0, 0.185, 0, 0.035, 0.027, 0.005, 9, { ...glaze, topO: dark });
    m.cyl(0, 0.14, 0, 0.037, 0.035, 0.009, 9, brass);
    m.beam(0.026, 0.162, 0, 0.094, 0.138, 0, 0.016, glaze);
    m.beam(0.094, 0.138, 0, 0.06, 0.06, 0, 0.016, glaze);
  });
}

function trestles(m) {
  m.box(0, 0.16, 0, 3.08, 0.068, 0.065, oak);
  m.box(0, 0.45, 0, 3.77, 0.065, 0.9, { ...boards, skip: '' });
  m.box(0, 0.515, 0, 3.8, 0.015, 0.69, linen);
  for (const s of [-1, 1]) {
    const x = s * 1.43;
    for (const side of [-1, 1]) m.beam(x + side * 0.04, -0.13, side * 0.42, x + side * 0.04, 0.44, -side * 0.25, 0.078, oak);
    m.box(x, 0.387, 0, 0.18, 0.063, 0.79, boards);
    m.box(s * 1.89, 0.15, 0, 0.02, 0.37, 0.69, linen);
    for (const y of [0.18, 0.24]) m.box(s * 1.9, y, 0, 0.009, 0.025, 0.69, trim);
    m.box(0, top, s * 0.32, 3.8, 0.006, 0.033, trim);
    for (const a of [-1.46, -0.49, 0.49, 1.46]) {
      m.cyl(a, top, 0.265 * s, 0.075, 0.094, 0.019, 9, { c: P.woodPale, topO: { c: P.wood } });
      const cup = a + 0.18 * s;
      m.cyl(cup, top, 0.25 * s, 0.027, 0.038, 0.077, 8, { ...brass, skip: 't' });
      m.cyl(cup, top + 0.077, 0.25 * s, 0.038, 0.031, 0.005, 8, { ...brass, topO: { c: lin('#592c1f') } });
      m.box(a - 0.132 * s, top + 0.006, 0.238 * s, 0.019, 0.008, 0.08, { c: P.stoneCap, lay: LAY.METAL });
      m.box(a - 0.132 * s, top + 0.006, 0.305 * s, 0.016, 0.013, 0.058, oak);
    }
  }
  pitcher(m, -1.69, top, 2.8, clay);
  pitcher(m, 1.67, top, -0.5, { c: P.copper });
}

function apples(m, y) {
  const colors = [lin('#b53321'), lin('#cd5130'), lin('#c3a04b')];
  // Two rows cradle a smaller top layer.
  for (let i = 0; i < 10; i++) {
    const upper = i >= 7, x = upper ? (i - 8) * 0.062 : (i - 3) * 0.031;
    const h = y + (upper ? 0.072 : 0.028), z = upper ? 0 : i % 2 ? -0.03 : 0.024;
    m.blob(x, h, z, 0.031, { nu: 6, nv: 4, sq: 0.91, noise: 0.07, c: colors[i % 3] });
    if (upper) m.beam(x, h + 0.023, z, x + 0.008, h + 0.042, z, 0.006, oak);
  }
}

function roast(m, y) {
  ham(m, -0.014, y + 0.054, -0.02, 0.29, 0.24, { c: P.red });
  for (const x of [-0.06, -0.113]) {
    m.cyl(x, y, 0.068, 0.046, 0.046, 0.012, 8, { c: P.leather, topO: { c: lin('#cf886a') } });
    y += 0.011;
  }
}

function dish(m, good) {
  const y = top + 0.03;
  m.push().scale(1.43, 1, 1);
  m.cyl(0, top, 0, 0.112, 0.154, 0.026, 12, { c: P.wood, skip: 't' });
  m.cyl(0, top + 0.026, 0, 0.154, 0.138, 0.004, 12, { c: P.woodPale, topO: { c: P.wood } });
  m.pop();
  if (good === 'bread') {
    loaf(m, -0.066, y, -0.012, 0.102);
    loaf(m, 0.086, y, 0.026, 0.071, { c: lin('#ad6536') });
  } else if (good === 'cheese') cheese(m, 0, y, 0, 0.106, 0.071, { cut: 1.21, a0: 0.83 });
  else if (good === 'fish') fish(m, 0, y + 0.039, 0, 0.32, -0.21);
  else if (good === 'meat' || good === 'venison') roast(m, y);
  else if (good === 'apple') apples(m, y);
  else if (good === 'cabbage') {
    for (const x of [-0.071, 0.071]) m.blob(x, y + 0.058, 0, 0.072, { nu: 7, nv: 5, sq: 0.84, c: P.moss });
  } else if (good === 'wine') pitcher(m, -0.018, y, 0.36, { c: lin('#633043') });
  else if (good === 'honey') {
    m.cyl(0, y, 0, 0.052, 0.073, 0.086, 9, { ...clay, skip: 't' });
    m.cyl(0, y + 0.086, 0, 0.073, 0.061, 0.006, 9, { ...clay, topO: { c: lin('#e8a22a') } });
    m.beam(0, y + 0.084, 0, 0.115, y + 0.153, -0.022, 0.012, oak);
  } else {
    m.cyl(0, y, 0, 0.129, 0.068, 0.073, 10, { c: P.copper });
    m.cyl(0, y + 0.073, 0, 0.018, 0.025, 0.03, 7, brass);
  }
}

// Court saves the number of fine courses, not the shopping list. Use covered
// dishes when the stores cannot identify them. Three courses guarantee all three.
function courses(p) {
  const count = p.feast.k;
  const fine = count === LUX.length ? LUX : LUX.filter(g => p.goods[g] >= 2).slice(0, count);
  const food = ['bread', 'apple', 'cheese', 'fish', 'meat', 'cabbage'].filter(g => p.goods[g] > 0);
  return [
    Array.from({ length: count }, (_, i) => fine[i] || 'lid'),
    food.length ? [food[0], food[1] || food[0]] : [],
  ];
}

const bounds = new Sphere();
export function drawFeasts(w, view, frustum) {
  for (const p of w.pl) {
    if (!(p.feast?.end > w.t)) continue;
    const table = feastTable(w, p);
    if (!table) continue;
    const { x, y, z, rot } = table, yaw = rot * Math.PI / 2;
    bounds.center.set(x, y + 0.4, z);
    bounds.radius = 2.1;
    if (!frustum.intersectsSphere(bounds)) continue;

    // The building pass already owns the material, instancing, shadows and disposal.
    const put = (name, build) => view.siteProp('feast-' + name, () => {
      const m = new Mesher();
      build(m);
      return m;
    }).put(x, y, z, Math.cos(yaw), Math.sin(yaw), neutral, 1, 0, 0);
    put('table', trestles);
    const [fine, food] = courses(p);
    if (fine.length) put(fine.join('-'), m => {
      fine.forEach((g, i) => m.at((i - (fine.length - 1) / 2) * 0.6, 0, 0, 0, () => dish(m, g)));
    });
    if (food.length) put(food.join('-'), m => {
      m.at(-1.2, 0, 0, 0, () => dish(m, food[0]));
      m.at(1.2, 0, 0, 0, () => dish(m, food[1]));
    });
  }
}
