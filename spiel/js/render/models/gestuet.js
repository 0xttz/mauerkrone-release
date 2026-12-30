// Litauisches Gestuet: langer, niedriger Blockstall mit Strohdach, davor eine grosse Koppel mit Stangenzaun, Heuschober am Pfahl.
// Der Stall steht auf den Kacheln 0..3 x 0..2 (js/data/buildings.js), der Rest bleibt begehbar. Die Pferde stellt buildings.js (paddock)
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { q4, kiste } from './burg.js';
import { haus, luke, stamm, BRETT, HELL } from './litauen-burg.js';
import { BALKEN, DUNKEL, EISEN } from './prussen-burg.js';

const PI = Math.PI, { cos, sin } = Math, dim = (c, k) => c.map(v => v * k), STROH = { c: P.thatchOld, lay: LAY.THATCH }, HEU = { c: lin('#8d7a48'), lay: LAY.STRAW };
// Boxentuer: unten Bohlen, oben offen ins Dunkle
function box(m, x) {
  q4(m, x - 0.36, 0, 0.09, x + 0.36, 0, 0.09, x + 0.36, 0.98, 0.09, x - 0.36, 0.98, 0.09, DUNKEL); for (const s of [-1, 1]) m.beam(x + s * 0.4, -0.2, 0.1, x + s * 0.4, 1.0, 0.1, 0.13, BALKEN); m.beam(x - 0.46, 1.0, 0.1, x + 0.46, 1.0, 0.1, 0.13, BALKEN);
  for (let i = 0; i < 3; i++) m.box(x - 0.23 + i * 0.23, 0, 0.13, 0.215, 0.58, 0.05, { ...BRETT, c: dim(BRETT.c, 0.85 + 0.3 * m.rnd()) }); m.beam(x - 0.34, 0.1, 0.17, x + 0.34, 0.48, 0.17, 0.06, BALKEN); m.box(x - 0.3, 0.42, 0.165, 0.24, 0.045, 0.03, EISEN);
}
// Heuschober um einen Pfahl, oben spitz
function schober(m, x, z, r, h) { m.cyl(x, -0.05, z, r * 0.86, r, h * 0.42, 12, { ...HEU, skip: 't' }); m.cyl(x, h * 0.42 - 0.05, z, r, r * 0.62, h * 0.32, 12, { ...HEU, c: dim(HEU.c, 1.06), skip: 't' }); m.cone(x, h * 0.74 - 0.05, z, r * 0.62, h * 0.26, 12, { ...HEU, c: dim(HEU.c, 1.12) }); m.beam(x, 0, z, x, h + 0.35, z, 0.07, BALKEN); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; m.beam(x + cos(a) * r * 0.2, h * 0.93, z + sin(a) * r * 0.2, x + cos(a) * r * 1.02, h * 0.36, z + sin(a) * r * 1.02, 0.05, BALKEN); } }
const trog = (m, x, z, ry, fuell) => m.at(x, 0, z, ry, m => { m.box(0, 0.1, 0, 1.3, 0.28, 0.4, { c: P.oakLight, lay: LAY.TIMBER, skip: '' }); q4(m, -0.56, 0.385, 0.14, 0.56, 0.385, 0.14, 0.56, 0.385, -0.14, -0.56, 0.385, -0.14, fuell); for (const s of [-0.5, 0.5]) m.box(s, -0.05, 0, 0.14, 0.17, 0.46, BALKEN); });

function gestuet(m, v) {
  haus(m, -2.02, -2.05, 2.2, 3.4, 1.5, 1.6, { ry: PI / 2, y: 0.18, ov: 0.34, dach: STROH, vorn: m => { m.box(0, 0.1, 0.1, 0.62, 0.95, 0.05, BRETT); luke(m, 0.75, 0.6, 0.02); }, seite: (m, s) => { if (s < 0) for (const x of [-1.08, 0, 1.08]) box(m, x); else for (const x of [-0.9, 0.9]) luke(m, x, 0.65, 0.02); } });
  // Sattelbalken neben dem Stall
  m.at(0.75, 0, -2.6, 0, m => { m.beam(-0.55, 0.72, 0, 0.55, 0.72, 0, 0.12, HELL); for (const s of [-1, 1]) for (const q of [-1, 1]) m.beam(s * 0.45, 0.7, 0, s * 0.5, -0.05, q * 0.24, 0.07, BALKEN); for (const x of [-0.24, 0.24]) { m.box(x, 0.74, 0, 0.3, 0.09, 0.34, { c: P.leather, lay: LAY.CLOTH, skip: '' }); for (const q of [-1, 1]) m.box(x, 0.42, q * 0.17, 0.22, 0.34, 0.03, { c: dim(P.leather, 0.85), lay: LAY.CLOTH, skip: '' }); } });
  schober(m, 2.85, -2.45, 0.72, 2.1); if (v) schober(m, 1.6, -3.0, 0.42, 1.3); trog(m, 3.35, -1.0, PI / 2, { c: lin('#4c5f66'), lay: LAY.METAL }); trog(m, -1.6, 0.35, 0, HEU);
  // Stangenzaun: Pfostenpaare mit drei liegenden Stangen, Einfahrt bei x 0,5
  const zaun = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.25)); m.at(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), m => { for (let i = 0; i <= n; i++) for (const s of [-1, 1]) m.cyl(L * i / n, -0.1, s * 0.09, 0.05, 0.042, 0.95 + 0.14 * m.rnd(), 5, BALKEN); for (const [y, r] of [[0.28, 0.05], [0.54, 0.05], [0.8, 0.055]]) for (let i = 0; i < n; i += 2) stamm(m, L * i / n - 0.16, L * Math.min(n, i + 2) / n + 0.16, y + 0.035 * ((i >> 1) & 1) + 0.03 * m.rnd(), 0, r); }); };
  zaun(-3.85, -0.45, -3.85, 3.3); zaun(-3.85, 3.3, -0.15, 3.3); zaun(1.15, 3.3, 3.85, 3.3); zaun(3.85, 3.3, 3.85, -3.35); zaun(3.85, -3.35, 0.15, -3.35);
  for (const s of [-1, 1]) { const x = 0.5 + s * 0.65; m.beam(x, -0.1, 3.3, x, 2.05, 3.3, 0.16, BALKEN); m.box(x, 1.3, 3.3, 0.22, 0.1, 0.22, { ...HELL, skip: '' }); } m.beam(-0.4, 2.0, 3.3, 1.4, 2.0, 3.3, 0.15, BALKEN); for (const s of [-1, 1]) m.box(0.5 + s * 1.0, 1.98, 3.3, 0.3, 0.16, 0.08, { ...HELL, skip: '' }); m.at(-0.1, 0, 3.2, 1.25, m => { for (const y of [0.3, 0.55, 0.8]) stamm(m, 0, 1.1, y, 0, 0.045); m.beam(0.06, 0.25, 0, 1.04, 0.85, 0, 0.06, BALKEN); m.beam(1.08, 0.18, 0, 1.08, 0.95, 0, 0.08, BALKEN); });
  m.banner(0.5, 1.9, 3.34, 0.34, 0.62); kiste(m, 1.55, 1.95, 0, 0.36, -1.5, -1.1, BRETT, '');
}
export const MODELS = alsBau({ gestuet: { variants: 2, make: gestuet } });
