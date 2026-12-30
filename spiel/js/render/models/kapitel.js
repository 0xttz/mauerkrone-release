// Die eilig geschlagene Sperrbrücke zwischen den beiden Türmen am Pregel.
// Die Lauffläche bleibt auf Höhe der Furche. Die ankommenden Boote drücken von Osten (+x).
import { LAY, lin } from '../kit.js';
import { LAY_SCALE } from '../textures.js';

const eiche = { c: lin('#77563b'), lay: LAY.TIMBER };
const kern = { c: lin('#574333'), lay: LAY.TIMBER };
const bast = { c: lin('#b39764'), lay: LAY.WICKER };
const bohlen = ['#937053', '#836348', '#957756', '#806349', '#9d7c58', '#be9561'].map(lin);

// Wo die Holmenden am Pfosten stoßen, liegt der Bund in der Kerbe.
function bund(m, x, y, z, s) {
  for (const h of [0, 0.044]) m.box(x, y + h, z, 0.23, 0.038, 0.207, { ...bast, skip: 'bt' });
  m.beam(x + s * 0.116, y + 0.09, z + 0.048, x + s * 0.116, y - 0.01, z - 0.048, 0.028, { ...bast, open: true });
}

// Aufgeschossenes Tau über dem Handlauf am nördlichen Turm.
function tau(m, x, y, z) {
  const punkt = a => [x + 0.068 - 0.068 * Math.cos(a), y - 0.14 + 0.208 * Math.cos(a), z + 0.122 * Math.sin(a)];
  let p = punkt(0);
  for (let i = 1; i <= 20; i++) {
    const q = punkt(i * Math.PI / 5);
    q[0] += i * 0.002;
    q[2] += i * 0.003;
    m.beam(...p, ...q, 0.026, { ...bast, open: true });
    p = q;
  }
  m.beam(...p, x + 0.085, y + 0.043, z + 0.08, 0.025, bast);
  m.beam(x + 0.085, y + 0.043, z + 0.08, x + 0.20, y - 0.49, z + 0.12, 0.025, bast);
}

function bruecke(m) {
  const teile = m.joche = [], teil = (art, i, s = 0) => teile.push([m.pos.length / 3, art, i, s]);
  // Dicht liegende einzelne Querbohlen mit durchgehender Maserung, dazwischen einzelne helle Ersatzhölzer.
  const n = 67, feld = 21 / n;
  let a = -10.5;
  for (let i = 0; i < n; i++) {
    teil('bohle', i);
    const b = i === n - 1 ? 10.5 : -10.5 + (i + 1) * feld + (m.rnd() - 0.5) * 0.066;
    const z = (a + b) / 2, h = (m.rnd() - 0.5) * 0.018, schief = (m.rnd() - 0.5) * 0.011;
    const c = bohlen[i === 7 || i === 45 || i === 46 ? 5 : Math.floor(m.rnd() * 5)];
    m.beam(-1.39 - 0.05 * m.rnd(), h, z - schief, 1.39 + 0.05 * m.rnd(), h, z + schief, 0.078, { c, tw: b - a - 0.014 });
    a = b;
  }

  for (const s of [-1, 1]) {
    const x = 1.405 * s, saat = m.seed, maserung = LAY_SCALE[LAY.TIMBER];
    // Stoß über dem Pfahl. Beim Abtreiben kann ein Feld samt Schwelle ausbrechen.
    for (let i = 0; i < 10; i++) {
      teil('schwelle', i, s);
      const a = i ? (i - 5) * 2.035 : -10.5, b = i < 9 ? (i - 4) * 2.035 : 10.5;
      m.seed = saat; // durchgehende Maserung und dieselbe Saat für Pfähle und Bünde
      m.beam(x, -0.162, a, x, -0.162, b, 0.26, { ...kern, tw: 0.18, v0: (a + 10.5) / maserung });
      m.beam(x, 0.083, Math.max(-10.45, a), x, 0.083, Math.min(10.45, b), 0.103, { ...eiche, tw: 0.15, v0: Math.max(0, a + 10.45) / maserung });
    }
    let last;
    for (let i = 0; i <= 10; i++) {
      teil('pfahl', i, s);
      const z = (i - 5) * 2.035 + (m.rnd() - 0.5) * 0.044;
      const h = 0.645 + 0.09 * m.rnd(), t = h + 0.08 + 0.068 * m.rnd();
      m.box(x, -1.76, z, 0.214, t + 1.76, 0.195, { ...kern, taper: 0.008, topO: { c: bohlen[3] } });
      if (i % 2 === 0) bund(m, x, h - 0.13, z, s);
      if (s > 0 && i === 1) tau(m, x, h, z + 0.31);
      if (i > 0) {
        teil('holm', i - 1, s);
        m.beam(x, last.h, last.z, x, h, z, 0.108, { ...eiche, tw: 0.124, open: true });
        const steigt = i % 2 === 0;
        m.beam(x, steigt ? 0.12 : last.h - 0.046, last.z, x, steigt ? h - 0.046 : 0.12, z, 0.078, { ...kern, open: true });
      }
      // Schräg gerammte Hölzer halten das Joch gegen die Schiffe und die Strömung.
      if (i > 0 && i < 10 && (s > 0 || i % 2 === 0)) {
        teil('pfahl', i, s);
        m.beam(s * 2.07, -0.52, z, x, h - 0.09, z, 0.148, { ...eiche, lay: LAY.BARK });
        m.beam(x, -0.06, z, s * 1.91, -0.06, z, 0.172, kern);
      }
      last = { h, z };
    }
  }
}

export const MODELS = { pr_bruecke: { variants: 1, make: bruecke } };
