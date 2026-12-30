// Reine Geländeformung für die fünf neuen Feldschlacht-Karten.
// Läuft sowohl auf einem rohen Kartenobjekt (aus generate()) als auch auf einer World-Instanz,
// damit Kartenvorschauen, Miniaturen, 3D-Bühne und Wegfindung exakt dieselbe Landschaft zeigen.
import { TER } from './terrain.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a || 1), 0, 1);
  return t * t * (3 - 2 * t);
};

// Einheitlicher Zugriff für rohe Maps und World-Objekte.
function viewOf(target) {
  const isWorld = !!target.map && target.map !== target;
  const map = isWorld ? target.map : target;
  const N = target.N ?? map.N;
  return {
    isWorld,
    w: isWorld ? target : null,
    map,
    N,
    C: N + 1,
    h: target.h || map.h,
    ter: map.ter,
    trees: isWorld ? target.trees : map.trees,
    props: map.props,
  };
}

function setVertex(v, x, z, y) {
  v.h[z * v.C + x] = y;
}

function clearTreesAndProps(v, clearTreesFn) {
  if (!clearTreesFn || !Array.isArray(v.trees)) return;
  if (v.isWorld) {
    for (const t of v.trees) {
      if (t.st !== 2 && clearTreesFn(t.x, t.z)) {
        if (typeof v.w.cutTree === 'function') v.w.cutTree(t, true);
        else {
          t.st = 2;
          if (v.w.treeAt) v.w.treeAt[v.w.idx(t.x, t.z)] = -1;
        }
      }
    }
  } else {
    v.map.trees = v.trees.filter(t => !clearTreesFn(t.x, t.z));
    v.trees = v.map.trees;
  }
}

function ensureGrove(v, cx, cz, r, kinds, density = 0.65) {
  if (v.isWorld || !Array.isArray(v.trees)) return;
  const has = new Set(v.trees.map(t => `${t.x | 0},${t.z | 0}`));
  const N = v.N;
  for (let z = Math.max(2, Math.floor(cz - r)); z <= Math.min(N - 3, Math.ceil(cz + r)); z++) {
    for (let x = Math.max(2, Math.floor(cx - r)); x <= Math.min(N - 3, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
      if (d > r) continue;
      const i = z * N + x;
      if (v.ter[i] === TER.DEEP || v.ter[i] === TER.SHALLOW || v.ter[i] === TER.DIRT || v.ter[i] === TER.ROCK) continue;
      v.ter[i] = TER.FOREST;
      const key = `${x},${z}`;
      if (has.has(key)) continue;
      // Deterministisches Streumuster ohne Math.random.
      const s = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      if (s < density * (1 - d / (r + 3))) {
        const k = kinds[Math.floor((s * 17) % kinds.length)];
        v.trees.push({ x: x + 0.35 + (s * 0.3), z: z + 0.35 + (((s * 7) % 1) * 0.3), k, g: 0.92, s: 0.95 + (s * 0.2) });
        has.add(key);
      }
    }
  }
}

export const CLEARING_ZONES = [
  { x: 44, z: 62, r: 9, n: 'Nordwest-Dickicht' },
  { x: 100, z: 62, r: 9, n: 'Nordost-Dickicht' },
  { x: 44, z: 82, r: 9, n: 'Südwest-Dickicht' },
  { x: 100, z: 82, r: 9, n: 'Südost-Dickicht' },
];

export const FROZEN_EIS_ZONE = { x: 72, z: 72, rx: 32, rz: 18 };

function sculptPass(v) {
  const { N, C, ter } = v;
  // Talsohle in x: 52..92, Schützenabsätze bei x: 45..52 und 92..99 (y ≈ 3.0), steile Felsflanken außen (bis y ≈ 8.2).
  for (let z = 46; z <= 98; z++) {
    const zRamp = smooth(46, 58, z) * (1 - smooth(86, 98, z));
    for (let x = 2; x <= N - 2; x++) {
      const dist = Math.abs(x - 72);
      const o = z * C + x;
      if (dist <= 27) {
        const ledgeProf = smooth(19, 23, dist);
        const target = 1.0 + 2.0 * ledgeProf * zRamp;
        const blend = smooth(46, 52, z) * (1 - smooth(92, 98, z));
        setVertex(v, x, z, lerp(v.h[o], target, Math.max(blend, zRamp)));
      } else if (zRamp > 0) {
        const cliff = 2.4 + 6.4 * smooth(27, 37, dist);
        setVertex(v, x, z, lerp(v.h[o], 1.0 + cliff * zRamp, zRamp));
      }
    }
  }
  for (let z = 46; z < 98; z++) {
    for (let x = 2; x < N - 2; x++) {
      const i = z * N + x;
      const dist = Math.abs(x - 72);
      if (dist <= 27) {
        if (ter[i] === TER.DEEP || ter[i] === TER.SHALLOW || ter[i] === TER.MARSH) ter[i] = TER.GRASS;
      } else if (dist > 28 && z >= 54 && z <= 90) {
        ter[i] = TER.ROCK;
      }
    }
  }
  if (Array.isArray(v.props)) {
    v.map.props = v.props.filter(q => !(
      (q.k === 'findling' || q.k === 'boulder') &&
      q.z >= 49.5 && q.z <= 94.5 && Math.abs(q.x - 72) <= 27.5
    ));
  }
  if (v.w?.nav?.findlinge) {
    for (let z = 50; z <= 94; z++) {
      for (let x = 44; x <= 100; x++) v.w.nav.findlinge.delete(z * N + x);
    }
  }
  clearTreesAndProps(v, (x, z) => z >= 50 && z <= 94 && Math.abs(x - 72) <= 27.5);
  return [2, 46, N - 2, 98];
}

function sculptRidge(v) {
  const { N, C, ter } = v;
  // Deutlicher Höhenrücken quer durch die Mitte (z ~ 72, y ≈ 4.6), beidseits sanfte Rampen, zwei Flankenkuppen.
  for (let z = 53; z <= 91; z++) {
    const zProf = smooth(53, 68, z) * (1 - smooth(76, 91, z));
    if (zProf <= 0) continue;
    for (let x = 18; x <= 126; x++) {
      const xProf = 1 - smooth(28, 40, Math.abs(x - 72));
      const add = 3.6 * zProf * xProf;
      if (add > 0.01) {
        const o = z * C + x;
        setVertex(v, x, z, lerp(v.h[o], 1.0 + add, clamp(zProf * xProf * 1.15, 0, 1)));
      }
    }
  }
  const spurs = [[38, 64], [106, 80]];
  for (const [sx, sz] of spurs) {
    for (let z = sz - 10; z <= sz + 10; z++) {
      for (let x = sx - 10; x <= sx + 10; x++) {
        if (x < 2 || z < 2 || x >= C - 2 || z >= C - 2) continue;
        const d = Math.hypot(x - sx, z - sz);
        if (d > 9) continue;
        const prof = 1 - smooth(1.5, 9, d);
        const o = z * C + x;
        const target = 1.0 + 1.8 * prof;
        if (target > v.h[o]) setVertex(v, x, z, target);
      }
    }
  }
  for (let z = 54; z < 90; z++) {
    for (let x = 22; x < 122; x++) {
      const i = z * N + x;
      if (ter[i] === TER.DEEP || ter[i] === TER.SHALLOW || ter[i] === TER.MARSH) ter[i] = TER.GRASS;
      if (Math.abs(z - 72) <= 3 && Math.abs(x - 72) <= 30) ter[i] = TER.DRY;
    }
  }
  clearTreesAndProps(v, (x, z) =>
    (z >= 58 && z <= 86 && Math.abs(x - 72) <= 31) ||
    spurs.some(([sx, sz]) => Math.hypot(x - sx, z - sz) <= 5.5)
  );
  ensureGrove(v, 26, 72, 9, [1, 4], 0.65);
  ensureGrove(v, 118, 72, 9, [1, 2], 0.65);
  return [18, 52, 126, 92];
}

function sculptCauseway(v) {
  const { N, C, ter } = v;
  const isIsland = (x, z) => Math.hypot(x - 40, z - 72) <= 6.2 || Math.hypot(x - 104, z - 72) <= 6.2;
  const isPool = (x, z) => (
    !isIsland(x, z) &&
    (Math.hypot((x - 44) / 14, (z - 60) / 5.5) <= 1.0 ||
     Math.hypot((x - 44) / 14, (z - 84) / 5.5) <= 1.0 ||
     Math.hypot((x - 100) / 14, (z - 60) / 5.5) <= 1.0 ||
     Math.hypot((x - 100) / 14, (z - 84) / 5.5) <= 1.0)
  );
  // Breites Bruchmoor links und rechts des festen Erddamms in der Mitte + flache Moorlachen in äußeren Senken.
  for (let z = 49; z <= 95; z++) {
    for (let x = 16; x <= 128; x++) {
      const dx = Math.abs(x - 72);
      const o = z * C + x;
      if (dx <= 7) {
        setVertex(v, x, z, lerp(v.h[o], 1.15, 0.85));
      } else if (isIsland(x, z)) {
        setVertex(v, x, z, lerp(v.h[o], 1.05, 0.8));
      } else if (isPool(x, z) && dx >= 17) {
        setVertex(v, x, z, lerp(v.h[o], -0.28, 0.92));
      } else if (dx >= 9 && z >= 54 && z <= 90 && x >= 18 && x <= 126) {
        setVertex(v, x, z, lerp(v.h[o], 0.45, 0.78));
      }
    }
  }
  for (let z = 36; z < 118; z++) {
    for (let x = 16; x < 128; x++) {
      const i = z * N + x;
      const px = x + 0.5, pz = z + 0.5;
      const dx = Math.abs(px - 72);
      if (dx <= 6.5) {
        ter[i] = TER.DIRT;
      } else if (isIsland(px, pz)) {
        ter[i] = TER.GRASS;
      } else if (isPool(px, pz) && dx >= 17) {
        ter[i] = TER.SHALLOW;
      } else if (z >= 52 && z <= 92 && dx >= 8.5 && x >= 18 && x <= 126) {
        ter[i] = TER.MARSH;
      } else if (ter[i] === TER.DEEP || ter[i] === TER.SHALLOW) {
        ter[i] = TER.GRASS;
      }
    }
  }
  clearTreesAndProps(v, (x, z) =>
    (Math.abs(x - 72) <= 8 && z >= 36 && z <= 118) ||
    (z >= 54 && z <= 90 && Math.abs(x - 72) >= 8.5 && Math.abs(x - 72) <= 54 && !isIsland(x, z))
  );
  return [16, 36, 128, 118];
}

function sculptClearing(v) {
  const { N, C, ter } = v;
  // Zufällige Felsschwellen in der Schneise glätten und eine sanfte Wachtkuppe im Zentrum (72, 72, r = 10, y ≈ 2.2) formen.
  for (let z = 48; z <= 96; z++) {
    const bz = smooth(48, 56, z) * (1 - smooth(88, 96, z));
    for (let x = 48; x <= 96; x++) {
      const bx = smooth(48, 56, x) * (1 - smooth(88, 96, x));
      const blend = bz * bx;
      if (blend <= 0) continue;
      const d = Math.hypot(x - 72, z - 72);
      const knoll = d < 10 ? 1.2 * (1 - smooth(1.5, 10, d)) : 0;
      const o = z * C + x;
      setVertex(v, x, z, lerp(v.h[o], 1.0 + knoll, blend));
    }
  }
  // Vier dichte Waldhinterhalt-Taschen an den Rändern der offenen Schneise garantieren.
  for (let z = 44; z < 100; z++) {
    for (let x = 22; x < 122; x++) {
      const i = z * N + x;
      const dx = Math.abs(x + 0.5 - 72);
      if (dx <= 18 && z >= 52 && z <= 92) {
        if (ter[i] === TER.DEEP || ter[i] === TER.SHALLOW || ter[i] === TER.MARSH) ter[i] = TER.GRASS;
      } else if (CLEARING_ZONES.some(a => Math.hypot(x + 0.5 - a.x, z + 0.5 - a.z) <= a.r)) {
        if (ter[i] !== TER.DIRT) ter[i] = TER.FOREST;
      }
    }
  }
  clearTreesAndProps(v, (x, z) => Math.abs(x - 72) <= 18 && z >= 52 && z <= 92);
  for (const a of CLEARING_ZONES) ensureGrove(v, a.x, a.z, a.r + 1, [0, 1, 4], 0.72);
  return [22, 44, 122, 100];
}

function sculptFrozen(v) {
  const { N, C, ter } = v;
  const ez = FROZEN_EIS_ZONE;
  v.map.eisZone = { ...ez };
  v.map.season = 3;
  // Zugefrorener See: völlig ebene, begehbare Eisfläche (y = 0.22) mit deutlichen Nord-/Südufer-Steilhängen.
  for (let z = Math.floor(ez.z - ez.rz - 18); z <= Math.ceil(ez.z + ez.rz + 18); z++) {
    for (let x = Math.floor(ez.x - ez.rx - 10); x <= Math.ceil(ez.x + ez.rx + 10); x++) {
      if (x < 1 || z < 1 || x >= C - 1 || z >= C - 1) continue;
      const nx = (x - ez.x) / ez.rx;
      const nz = (z - ez.z) / ez.rz;
      const e = Math.hypot(nx, nz);
      const o = z * C + x;
      if (e <= 1.0) {
        setVertex(v, x, z, 0.22);
      } else if (e <= 2.0) {
        const bankMask = smooth(0.42, 0.72, Math.abs(nz));
        const roadRamp = 1 - smooth(4, 11, Math.abs(x - ez.x));
        const bluffH = lerp(1.75, 1.0, roadRamp);
        const crestH = lerp(Math.max(0.95, v.h[o]), bluffH, bankMask);
        if (e <= 1.32) {
          setVertex(v, x, z, lerp(0.22, crestH, smooth(1.0, 1.32, e)));
        } else if (e <= 1.55) {
          setVertex(v, x, z, lerp(v.h[o], crestH, bankMask));
        } else {
          setVertex(v, x, z, lerp(crestH, v.h[o], smooth(1.55, 2.0, e)));
        }
      }
    }
  }
  for (let z = Math.floor(ez.z - ez.rz - 4); z <= Math.ceil(ez.z + ez.rz + 4); z++) {
    for (let x = Math.floor(ez.x - ez.rx - 4); x <= Math.ceil(ez.x + ez.rx + 4); x++) {
      if (x < 1 || z < 1 || x >= N - 1 || z >= N - 1) continue;
      const i = z * N + x;
      const e = Math.hypot((x + 0.5 - ez.x) / ez.rx, (z + 0.5 - ez.z) / ez.rz);
      const isle = Math.hypot(x + 0.5 - ez.x, z + 0.5 - ez.z) <= 3.6;
      if (isle) ter[i] = TER.GRASS;
      else if (e <= 1.0) ter[i] = TER.SAND;
      else if (ter[i] === TER.DEEP || ter[i] === TER.SHALLOW) ter[i] = TER.SAND;
    }
  }
  clearTreesAndProps(v, (x, z) => Math.hypot((x - ez.x) / ez.rx, (z - ez.z) / ez.rz) <= 1.05);
  return [ez.x - ez.rx - 10, ez.z - ez.rz - 18, ez.x + ez.rx + 10, ez.z + ez.rz + 18];
}

const SCULPTORS = {
  pass: sculptPass,
  ridge: sculptRidge,
  causeway: sculptCauseway,
  clearing: sculptClearing,
  frozen: sculptFrozen,
};

// Formt eine rohe Map oder World. Gibt die betroffene Bounding-Box [x0, z0, x1, z1] zurück oder null.
export function sculptFieldMap(target, kind) {
  const fn = SCULPTORS[kind];
  if (!fn || !target) return null;
  return fn(viewOf(target));
}
