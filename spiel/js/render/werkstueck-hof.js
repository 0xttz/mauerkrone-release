// Werkstücke der Höfe: der Korb im Krautbeet und was darin liegt, das Beet selbst, das geschorene Vlies, der Eimer am Trog. Wie werkstueck.js: Alles folgt aus der Schrittliste der Leute, nichts wird gemerkt.
// HOFBILDER je Betrieb { antrieb, zeichne(Z, b, G, w, T) }, HOFFORM die kleinen Formen dazu. Beides liest werkstueck.js erst beim Zeichnen, denn beide Dateien laden einander.
import { Sphere, Vector3 } from '../../lib/three.webgpu.js';
import { LAY, lin } from './kit.js';
import { P } from './palette.js';
import { CROPS } from './models/crops.js';
import { BEET, SCHUR, SCHWEIN, KAESE, KORN, KIEPE, ARM, JUNG } from '../data/gewerke-hof.js';
import { abgestellt, amWerk, fangstand, gelagert, gewerkVon, holtNoch, imZug, mitHonig, uferFrei, amUfer, UFERZEIT } from '../sim/gewerk.js';
import { HIEB, feldstand, gabel, rechts, seite } from '../sim/ernte.js';
import { GOODS } from '../data/goods.js';
import { hash2 } from '../core/rng.js';
import { lage } from './werkstueck.js';
import { krautgriff } from './figures/arbeit-griff.js';
import { amTisch, fleischbrett } from './figures/jagd.js';
import { WATER_Y } from '../data/balance.js';
import { schwimmer, wurfweite, korbstand, RUTE_AB } from './figures/schwimmer.js';
import { FANG, BISS, AB, LAND, rute, putzfisch } from './figures/arbeit-fisch.js';

const { sin, cos, min, max, abs, floor, PI } = Math, klemm = t => max(0, min(1, t)), weich = t => { t = klemm(t); return t * t * (3 - 2 * t); };
const HOLZ = { c: P.oakLight, lay: LAY.TIMBER }, EISEN = { c: P.iron, lay: LAY.METAL };

const WOLLE = lin('#b5ac97'), WOLLE2 = lin('#cdc4ae'), SACK = lin('#aba28c'), SEIL = { c: lin('#8a7350'), lay: LAY.WICKER };
export const HOFFORM = {
  angelbock: m => {
    const { a, griff: [x, y, z] } = rute(0);
    for (const d of [0.09, 0.35]) {
      const h = y + cos(a) * d, v = z + sin(a) * d;
      m.beam(x, -0.07, v, x, h - 0.03, v, 0.023, HOLZ);
      for (const s of [-1, 1]) m.beam(x, h - 0.04, v, x + 0.038 * s, h + 0.027, v, 0.013, HOLZ);
    }
  },
  uferangel: m => {
    const { a, griff: [x, y, z] } = rute(0);
    const punkt = d => [x, y + cos(a) * d, z + sin(a) * d];
    for (const [von, bis, dick] of [[-0.12, 0.35, 0.022], [0.35, 0.8, 0.016], [0.8, 1.22, 0.009]])
      m.beam(...punkt(von), ...punkt(bis), dick, HOLZ);
  },
  angelschnur: m => m.beam(0, 0, 0, 0, 1, 0, 0.003, SEIL),
  schwimmer: m => m.blob(0, 0, 0, 0.017, { c: lin('#a23f36'), nu: 6, nv: 4 }),
  fisch: m => { m.push(); m.scale(0.035, 0.022, 0.105); m.blob(0, 0, 0, 1, { c: lin('#a9bcc4'), lay: LAY.PLAIN, nu: 8, nv: 5 }); m.pop(); m.box(0, -0.012, -0.115, 0.05, 0.022, 0.03, { c: lin('#7f98a4'), lay: LAY.PLAIN, bottom: true }); },
  wabenschuessel: m => { m.cyl(0, 0, 0, 0.072, 0.114, 0.045, 12, { c: lin('#b39a74'), lay: LAY.TIMBER, bottom: true, topO: { c: lin('#7a6242') } }); m.cyl(0, 0.040, 0, 0.118, 0.118, 0.012, 12, { c: lin('#c4aa80'), lay: LAY.TIMBER, skip: 'tb' }); },
  wabenstueck: m => { m.box(0, 0, 0, 0.09, 0.032, 0.06, { c: lin('#d29a2c'), lay: LAY.PLAIN, bottom: true }); m.box(0, 0.032, 0, 0.082, 0.004, 0.052, { c: lin('#e8b94a'), lay: LAY.PLAIN }); },
  wachskiste: m => { m.box(0, 0, 0, 0.24, 0.014, 0.17, { ...HOLZ, bottom: true }); for (const s of [-1, 1]) { m.box(s * 0.115, 0.014, 0, 0.012, 0.045, 0.17, HOLZ); m.box(0, 0.014, s * 0.08, 0.22, 0.045, 0.012, HOLZ); } },
  honigtopf: m => { m.cyl(0, 0, 0, 0.044, 0.064, 0.05, 10, { c: lin('#a86b48'), lay: LAY.PLAIN, bottom: true }); m.cyl(0, 0.05, 0, 0.064, 0.042, 0.06, 10, { c: lin('#b3744f'), lay: LAY.PLAIN }); m.cyl(0, 0.108, 0, 0.050, 0.046, 0.022, 9, { c: lin('#ddd3bd'), lay: LAY.CLOTH }); },
  wachsscheibe: m => m.cyl(0, 0, 0, 0.050, 0.044, 0.050, 9, { c: lin('#c9a94e'), lay: LAY.PLAIN, bottom: true }),
  // Handkorb wie LOADS.handkorb in figures/props.js, mit stehendem Bügel
  handkorb: m => { const o = { c: lin('#c9a468'), lay: LAY.WICKER }; m.cyl(0, 0, 0, 0.066, 0.084, 0.094, 10, { ...o, skip: 't', bottom: true }); m.cyl(0, 0.088, 0, 0.087, 0.087, 0.014, 10, { c: lin('#a8844e'), lay: LAY.WICKER, topO: { c: lin('#5a4428') } }); for (const s of [-1, 1]) m.beam(s * 0.078, 0.095, 0, s * 0.02, 0.165, 0, 0.012, o); m.beam(-0.022, 0.165, 0, 0.022, 0.165, 0, 0.014, o); },
  apfel: m => m.blob(0, 0, 0, 0.032, { c: lin('#b3442c'), nu: 6, nv: 4 }), weintraube: m => { for (let i = 0; i < 4; i++) m.blob(0.018 * cos(i * 2.1), -0.012 * i, 0.018 * sin(i * 2.1), 0.022, { c: lin(i % 2 ? '#5c4257' : '#4a3048'), lay: LAY.PLAIN, nu: 5, nv: 4 }); }, dolde: m => m.blob(0, 0, 0, 0.028, { c: lin('#8a9548'), lay: LAY.LEAF, nu: 5, nv: 4, sq: 1.3 }),
  apfelhaufen: m => { for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.088 * Math.sqrt((i + 0.3) / 12); m.blob(cos(a) * r, 0.012 + 0.045 * (1 - r / 0.09), sin(a) * r, 0.034, { c: lin(['#b3442c', '#c98a3a', '#a03a2a', '#a8a84e'][i % 4]), nu: 7, nv: 5 }); } },
  kiepe: m => { const o = { c: lin('#b08d56'), lay: LAY.WICKER }; m.cyl(0, 0, 0, 0.066, 0.086, 0.13, 10, { ...o, skip: 't', bottom: true }); m.cyl(0, 0.13, 0, 0.086, 0.104, 0.15, 10, { ...o, skip: 't' }); m.cyl(0, 0.272, 0, 0.108, 0.108, 0.016, 10, { c: lin('#8d6e40'), lay: LAY.WICKER, topO: { c: lin('#4a3822') } }); for (const s of [-1, 1]) m.beam(s * 0.06, 0.26, 0.085, s * 0.07, 0.06, 0.10, 0.014, { c: lin('#6d4a30'), lay: LAY.CLOTH }); },
  doldenhaufen: m => { for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.085 * Math.sqrt((i + 0.3) / 14); m.blob(cos(a) * r, 0.02 + 0.05 * (1 - r / 0.09), sin(a) * r, 0.034, { c: lin(['#8a9548', '#979f5a', '#76823c'][i % 3]), lay: LAY.LEAF, nu: 6, nv: 4, sq: 1.2, noise: 0.15 }); } },
  traubenhaufen: m => { for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.088 * Math.sqrt((i + 0.3) / 16); m.blob(cos(a) * r, 0.02 + 0.05 * (1 - r / 0.09), sin(a) * r, 0.030, { c: lin(['#4a3048', '#5c4257', '#3c2839'][i % 3]), lay: LAY.PLAIN, nu: 6, nv: 5 }); } },
  // Weizenfeld
  schwad: m => { const o = { c: lin('#cfae5a'), lay: LAY.STRAW }; m.push(); m.scale(0.26, 0.07, 0.50); m.blob(0, 0.45, 0, 1, { ...o, nu: 11, nv: 5, noise: 0.22, half: true }); m.pop(); for (let i = 0; i < 16; i++) { const a = -0.24 + 0.48 * m.rnd(), z = -0.46 + 0.92 * m.rnd(); m.beam(a - 0.16, 0.03 + 0.05 * m.rnd(), z, a + 0.17, 0.02 + 0.07 * m.rnd(), z + 0.10 * (m.rnd() - 0.5), 0.012, { c: lin(i % 3 ? '#dcc070' : '#b8944a'), lay: LAY.STRAW, open: true }); } },
  haufen: m => { m.push(); m.scale(0.36, 0.22, 0.28); m.blob(0, 0.35, 0, 1, { c: lin('#cfae5a'), lay: LAY.STRAW, nu: 11, nv: 6, noise: 0.26, half: true }); m.pop(); for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 0.16 + 0.16 * m.rnd(); m.beam(cos(a) * r * 0.4, 0.16 + 0.08 * m.rnd(), sin(a) * r * 0.4, cos(a) * r * 1.3, 0.02, sin(a) * r, 0.013, { c: lin(i % 3 ? '#dcc070' : '#b8944a'), lay: LAY.STRAW, open: true }); } },
  korngarbe: m => { const P = [[-0.34, 0.085], [-0.18, 0.074], [0, 0.056], [0.16, 0.076], [0.32, 0.105]]; for (let i = 0; i < 4; i++) m.cyl(0, P[i][0], 0, P[i][1], P[i + 1][1], P[i + 1][0] - P[i][0], 11, { c: lin(i > 2 ? '#d9b95c' : '#c9a856'), lay: LAY.STRAW, bottom: true }); m.cyl(0, -0.012, 0, 0.062, 0.062, 0.03, 10, { c: lin('#a8843e'), lay: LAY.STRAW, skip: 'tb' }); for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.05 + 0.05 * (i % 3) / 2; m.beam(cos(a) * r, 0.28, sin(a) * r, cos(a) * r * 1.5, 0.42, sin(a) * r * 1.5, 0.018, { c: lin('#e2c56c'), lay: LAY.STRAW, open: true }); } },
  sensenblatt: m => { m.beam(-0.44, 0.0, 0, 0.36, 0.03, 0, 0.026, HOLZ); m.beam(-0.05, 0.015, 0, -0.05, 0.02, 0.09, 0.018, HOLZ); m.beam(0.36, 0.03, 0, 0.36, 0.012, 0.20, 0.034, { c: lin('#8d949e'), lay: LAY.METAL }); m.beam(0.36, 0.012, 0.20, 0.29, 0.006, 0.38, 0.022, { c: lin('#9aa1ab'), lay: LAY.METAL }); },
  // Schwaighof. Eimer und Joch wie LOADS.milk, die Bretter wie LOADS.teig und LOADS.cheese in figures/props.js
  milcheimer: m => { m.cyl(0, 0, 0, 0.058, 0.074, 0.138, 10, { c: lin('#b39a74'), lay: LAY.PLANKS, bottom: true, topO: { c: lin('#5a4a34') } }); for (const y of [0.024, 0.106]) m.cyl(0, y, 0, 0.059 + y * 0.12, 0.06 + y * 0.12, 0.014, 10, { ...EISEN, skip: 'tb' });
    for (const s of [-1, 1]) m.beam(s * 0.073, 0.13, 0, s * 0.015, 0.24, 0, 0.01, EISEN);
    m.beam(-0.02, 0.24, 0, 0.02, 0.24, 0, 0.014, HOLZ); },
  milchspiegel: m => m.cyl(0, 0, 0, 0.063, 0.063, 0.007, 10, { c: lin('#efe9da'), lay: LAY.PLAIN, skip: 'b' }),
  jochholz: m => { const P = [[-0.33, -0.030], [-0.17, 0.004], [0, 0], [0.17, 0.004], [0.33, -0.030]]; for (let i = 0; i < 4; i++) m.beam(P[i][0], P[i][1], 0, P[i + 1][0], P[i + 1][1], 0, 0.032, HOLZ); for (const s of [-1, 1]) m.beam(s * 0.315, -0.028, 0, s * 0.315, -0.05, 0.09, 0.010, SEIL); },
  formbrett: m => { m.box(0, 0, 0, 0.29, 0.012, 0.18, { c: lin('#c7a878'), lay: LAY.PLANKS, bottom: true }); for (let i = 0; i < 8; i++) m.blob(-0.102 + (i % 4) * 0.068, 0.026, i < 4 ? -0.042 : 0.042, 0.032, { c: lin('#e4dcc2'), lay: LAY.PLAIN, nu: 8, nv: 4, sq: 0.7, noise: 0.03 }); },
  laibbrett: m => { m.box(0, 0, 0, 0.23, 0.012, 0.17, { c: lin('#c7a878'), lay: LAY.PLANKS, bottom: true }); m.cyl(0, 0.012, 0, 0.082, 0.082, 0.048, 12, { c: lin('#c9a850'), lay: LAY.PLAIN, topO: { c: lin('#dcc076') } }); m.cyl(0.006, 0.060, 0.004, 0.062, 0.062, 0.042, 11, { c: lin('#b38a48'), lay: LAY.PLAIN, topO: { c: lin('#d2b46c') } }); },
  kuhhaut: m => { m.beam(0, 0.0, -0.22, 0, 0.0, 0.22, 0.03, HOLZ); m.box(0.02, -0.34, 0, 0.018, 0.34, 0.34, { c: lin('#9a6a44'), lay: LAY.CLOTH, bottom: true }); m.box(-0.02, -0.22, 0, 0.018, 0.22, 0.32, { c: lin('#8c5e3c'), lay: LAY.CLOTH, bottom: true }); m.box(0.031, -0.26, 0.04, 0.004, 0.16, 0.12, { c: lin('#e8dcc8'), lay: LAY.CLOTH }); },
  wild: m => { const o = { c: lin('#8a6a48'), lay: LAY.CLOTH }; m.push(); m.scale(0.075, 0.062, 0.21); m.blob(0, 0, 0, 1, { ...o, nu: 10, nv: 6, noise: 0.05 }); m.pop(); m.beam(0, 0.0, 0.17, 0.03, 0.03, 0.30, 0.05, o); m.blob(0.035, 0.035, 0.34, 0.036, { ...o, nu: 7, nv: 5 }); for (const z of [-0.15, 0.12]) for (const s of [-1, 1]) m.beam(0.03 * s, -0.03, z, 0.13, -0.045, z + 0.03 * s, 0.018, o); },
  wildfleisch: m => { m.push(); m.scale(0.068, 0.055, 0.20); m.blob(0, 0, 0, 1, { c: lin('#8f4038'), lay: LAY.PLAIN, nu: 10, nv: 6, noise: 0.06 }); m.pop(); for (const z of [-0.14, 0.12]) m.beam(0.02, -0.02, z, 0.12, -0.04, z + 0.02, 0.026, { c: lin('#9a5046'), lay: LAY.PLAIN }); },
  wilddecke: m => { m.box(0, 0, 0, 0.13, 0.022, 0.22, { c: lin('#8a6a48'), lay: LAY.CLOTH, bottom: true }); m.box(-0.01, 0.022, 0.01, 0.11, 0.018, 0.19, { c: lin('#a5835c'), lay: LAY.CLOTH }); },
  // Schweinehof
  trank: m => { m.quad(...[[-0.62, 0, 0.115], [0.62, 0, 0.115], [0.62, 0, -0.115], [-0.62, 0, -0.115]].map(p => new Vector3(...p)), { c: lin('#8d6f46'), lay: LAY.SOIL, noAO: true }); for (const [x, z, c, r] of [[-0.44, 0.02, '#b0632f', 0.05], [-0.14, -0.04, '#c0a868', 0.045], [0.16, 0.03, '#86994c', 0.05], [0.42, -0.02, '#b0632f', 0.045]]) m.blob(x, 0.004, z, r, { c: lin(c), nu: 6, nv: 3, sq: 0.55 }); },
  hackklotz: m => { m.cyl(0, 0, 0, 0.215, 0.195, SCHWEIN.hoch, 11, { c: lin('#7a5a3c'), lay: LAY.BARK, topO: { c: lin('#b08a5c'), lay: LAY.TIMBER } }); m.blob(0.10, SCHWEIN.hoch - 0.002, -0.05, 0.06, { c: lin('#7d3a30'), nu: 7, nv: 2, sq: 0.06 }); },
  schweinehaelfte: m => { const o = { c: lin('#b9857a'), lay: LAY.PLAIN }; m.push(); m.scale(0.075, 0.05, 0.27); m.blob(0, 0, 0, 1, { ...o, nu: 10, nv: 6, noise: 0.05 }); m.pop(); m.push(); m.move(0.035, 0.012, 0); m.scale(0.045, 0.036, 0.2); m.blob(0, 0, 0, 1, { c: lin('#8d3f38'), lay: LAY.PLAIN, nu: 8, nv: 5, noise: 0.05 }); m.pop(); for (const z of [-0.2, 0.2]) m.beam(0, 0, z, 0.05, -0.02, z * 1.5, 0.03, o); },
  fleischbrett: m => m.box(0, 0, 0, 0.26, 0.012, 0.17, { c: lin('#b99a6c'), lay: LAY.PLANKS, bottom: true }),
  fleisch: m => { m.blob(0, 0.022, 0, 0.048, { c: lin('#7d3a32'), lay: LAY.PLAIN, nu: 8, nv: 4, sq: 0.6, noise: 0.12 }); m.blob(0.018, 0.034, 0.008, 0.026, { c: lin('#c9b0a0'), lay: LAY.PLAIN, nu: 6, nv: 3, sq: 0.5 }); },
  hautrolle: m => { m.push(); m.move(0, 0.035, 0); m.rotZ(PI / 2); m.cyl(0, -0.13, 0, 0.034, 0.036, 0.26, 8, { c: lin('#c79a86'), lay: LAY.CLOTH, bottom: true }); m.pop(); m.box(0.02, 0, 0.03, 0.2, 0.012, 0.09, { c: lin('#b98a76'), lay: LAY.CLOTH }); },
  beil: m => { m.beam(0, 0, 0, 0, 0.27, 0, 0.022, HOLZ); m.box(0.035, 0.0, 0, 0.09, 0.075, 0.014, { c: lin('#8d949e'), lay: LAY.METAL, bottom: true }); },
  // Ein Bausch vom Vlies, Größe 1. Die Rolle liegt wie LOADS.vlies in figures/props.js, der volle Sack wie LOADS.wool
  flocke: m => { m.blob(0, 0.5, 0, 0.78, { c: WOLLE2, lay: LAY.CLOTH, nu: 8, nv: 5, noise: 0.24, sq: 0.8 }); for (let i = 0; i < 4; i++) { const a = i * 1.6; m.blob(cos(a) * 0.5, 0.42 + 0.2 * (i % 2), sin(a) * 0.5, 0.42, { c: i % 2 ? WOLLE : WOLLE2, lay: LAY.CLOTH, nu: 6, nv: 4, noise: 0.25 }); } },
  vliesrolle: m => { const P = [[-0.155, 0.050], [-0.13, 0.078], [0, 0.088], [0.13, 0.078], [0.155, 0.050]]; for (let i = 0; i < 4; i++) m.cyl(0, P[i][0], 0, P[i][1], P[i + 1][1], P[i + 1][0] - P[i][0], 10, { c: WOLLE, lay: LAY.CLOTH, bottom: true }); m.cyl(0, -0.010, 0, 0.091, 0.091, 0.020, 10, { ...SEIL, skip: 'tb' }); },
  leersack: m => { // wirklich hohl: Eine dunkle Scheibe obenauf glänzt in tiefer Sonne wie ein Deckel
    m.cyl(0, 0, 0, 0.115, 0.145, 0.10, 10, { c: SACK, lay: LAY.CLOTH, skip: 't', bottom: true }); m.cyl(0, 0.10, 0, 0.145, 0.120, 0.13, 10, { c: SACK, lay: LAY.CLOTH, skip: 't' }); m.cyl(0, 0.215, 0, 0.126, 0.134, 0.034, 10, { c: lin('#d8cfb8'), lay: LAY.CLOTH, skip: 'tb' });
    const p = (k, r, y) => new Vector3(r * cos(k * PI / 5), y, r * sin(k * PI / 5)); for (let k = 0; k < 10; k++) { m.quad(p(k, 0.122, 0.12), p(k + 1, 0.122, 0.12), p(k + 1, 0.133, 0.249), p(k, 0.133, 0.249), { c: lin('#6f6654'), lay: LAY.CLOTH }); m.quad(p(k, 0.105, 0.02), p(k + 1, 0.105, 0.02), p(k + 1, 0.122, 0.12), p(k, 0.122, 0.12), { c: lin('#3a3428'), lay: LAY.CLOTH }); } m.cyl(0, 0.01, 0, 0.106, 0.106, 0.012, 10, { c: lin('#2a251c'), lay: LAY.CLOTH });
  },
  wollsack: m => { m.blob(0, 0.135, 0, 0.142, { c: SACK, lay: LAY.CLOTH, nu: 10, nv: 7, noise: 0.10, sq: 1.05 }); m.cyl(0, 0.125, 0, 0.145, 0.145, 0.020, 12, { ...SEIL, skip: 'tb' }); m.cyl(0, 0.262, 0, 0.030, 0.052, 0.045, 7, { c: SACK, lay: LAY.CLOTH }); },
  glut: m => m.cyl(0, 0, 0, 0.255, 0.235, 0.02, 9, { c: P.ember, lay: LAY.EMBER, skip: 'b' }),
  asche: m => m.cyl(0, 0, 0, 0.25, 0.20, 0.012, 9, { c: lin('#4a4540'), lay: LAY.PLAIN, skip: 'b' }),
  glutrest: m => { for (let i = 0; i < 6; i++) { const a = i * 2.4, r = 0.05 + 0.024 * i; m.blob(r * cos(a), 0.012, r * sin(a), 0.024 + 0.006 * (i % 3), { c: i % 3 ? lin('#3b332e') : lin('#7a2a08'), lay: i % 3 ? LAY.ROCK : LAY.EMBER, nu: 5, nv: 3, flat: true, sq: 0.7 }); } },
  setzling: m => { m.blob(0, 0.050, 0, 0.062, { c: lin('#5a4632'), lay: LAY.SOIL, nu: 8, nv: 5, noise: 0.12 }); m.cyl(0, 0.094, 0, 0.026, 0.024, 0.012, 7, { ...SEIL, skip: 'b' }); m.beam(0, 0.09, 0, 0.01, 0.33, 0.01, 0.015, { c: lin('#5c4a39'), lay: LAY.BARK }); for (const [x, y, z, r] of [[0.01, 0.34, 0.01, 0.066], [-0.035, 0.265, 0.02, 0.046], [0.045, 0.275, -0.015, 0.048], [0.012, 0.415, 0.008, 0.044]]) m.blob(x, y, z, r, { c: lin('#6a7a38'), lay: LAY.LEAF, nu: 7, nv: 4, noise: 0.22 }); }, // so groß wie LOADS.sapling
  krautkopf: m => CROPS.cabbage.make(m, CROPS.cabbage.kopf, 0),
  erntekorb: m => { const o = { c: lin('#c9a468'), lay: LAY.WICKER }; m.cyl(0, 0, 0, 0.102, 0.128, 0.095, 12, { ...o, skip: 't', bottom: true }); m.cyl(0, 0.088, 0, 0.134, 0.134, 0.018, 12, { c: lin('#a8844e'), lay: LAY.WICKER, topO: { c: lin('#5a4428') } }); }, // so groß wie LOADS.korb
  // Eimer mit offenem Henkel, einmal leer, einmal mit Wasser
  hofeimer: m => { m.cyl(0, 0, 0, 0.066, 0.084, 0.13, 10, { c: lin('#a38a68'), lay: LAY.PLANKS, skip: 't', bottom: true }); m.cyl(0, 0.045, 0, 0.076, 0.076, 0.014, 10, { ...EISEN, skip: 'tb' }); m.cyl(0, 0.10, 0, 0.083, 0.084, 0.014, 10, { ...EISEN, skip: 'tb' }); m.cyl(0, 0.03, 0, 0.066, 0.066, 0.004, 10, { c: lin('#4a3a28'), lay: LAY.PLANKS }); for (const s of [-1, 1]) m.beam(s * 0.082, 0.12, 0, s * 0.05, 0.19, 0, 0.009, EISEN); m.beam(-0.052, 0.19, 0, 0.052, 0.19, 0, 0.012, HOLZ); },
};

// Trägt er dieses Gefäß gerade, oder hat er es auf dem Weg irgendwo abgestellt?
const inHand = (u, ...L) => !!u && (L.includes(u.carry) || L.includes(abgestellt(u)?.last) || L.includes(gelagert(u)?.last));

// Auf dem Hinweg trägt der Jäger ein ganzes Tier, zur Küche nur noch das zerlegte Wildbret.
// Bei der Übergabe am Lager ist der nächste Gang eventuell schon geplant.
export function hoflast(u, g, lager) {
  if (g === 'venison' && u.kind === 'hunter' && (lager?.last === g || !amWerk(u))) return 'meat';
  if (g === 'wax' && u.kind === 'beekeeper' && (lager?.rest === 'honey' || mitHonig(u))) return 'wachshonig';
  return g;
}

const erntemass = u => (u.kind === 'farmerF' ? 0.97 : 1) * (0.92 + 0.13 * ((u.sd ?? hash2(u.id, 3, 5)) * 7.77 % 1));

// ---------- Krautgarten ----------
const SAAT = 400, N = PI, KOPF = [[0.054, 0.045, 0.034], [-0.054, 0.047, 0.028], [0.002, 0.047, -0.054], [0, 0.105, 0.004]], KORBKOPF = 0.66; // Takte, bis die Saat halb hoch steht; so liegen die vier Köpfe im Korb (wie LOADS.cabbage in figures/props.js)
export const beetplatz = () => BEET.stuecke.flatMap(([x, z], j) => BEET.kopf.map(([a, c], i) => [x + a, z + c, j * BEET.je + i]));
// Stand jeder Pflanze: Wuchsstufe, rest = Strunk mit Hüllblättern, -1 = nichts. o der Pflanze: Stück mal vier plus Nummer
export function krautstand(w, b, G, F, T) {
  const S = F.C.stages, U = G.umlauf, reif = (b.cyc || 0) % U, erst = !b.cyc, ph = b.ph || 0, grow = b.grow || 0, L = ph !== 1 ? lage(w, b, G, null, T, ph) : null, jung = klemm((T - (b.saat ?? -1e6)) / SAAT) * 0.5, frei = ph === 2 && !(b.left > 0) && !L.u;
  const beim = L?.u ? floor(L.k / 100) % 10 : -1; // Stück beim Ernten, Beet beim Säen
  return F.P.map(p => {
    const j = floor(p.o / BEET.je), i = p.o % BEET.je, beet = floor(j / (BEET.stuecke.length / U)); let g;
    if (beet === reif) { if (ph < 2) g = erst ? grow : 0.5 + 0.5 * grow; else { const n = floor((b.left || 0) / BEET.je), von = BEET.stuecke.length / U, dran = beim === j; if (frei || (j % von < von - n && !dran)) return F.C.rest; if (dran && (L.i > i + 2 || (L.i === i + 2 && L.h > 0))) return F.C.rest; return S - 1; } }
    else if (ph === 0) { if (erst) return -1; if (!L.u || L.i < 1) return F.C.rest; const q = [2, 1, 0].indexOf(j % 3), n = 1 + q * 3 + (i > 1 ? 1 : 0); return L.i > n || (L.i === n && L.h > 0) ? -1 : F.C.rest; }
    else { g = jung; if (g < 0.03 && p.k > g * 32) return -1; }
    return max(0, min(S - 1, floor(g * (S - 1) * 1.12 + (p.k - 0.5) * 0.4)));
  });
}
const krautbild = {
  zeichne(Z, b, G, w, T) {
    const L = lage(w, b, G, null, T, b.ph || 0), ernte = b.ph === 2 && L.u, j = ernte ? floor(L.k / 100) % 10 : 0, i = ernte ? L.i : 0, u = ernte ? L.u : b.ws?.length ? w.unit(b.ws[0]) : null;
    if (!inHand(u, 'korb', 'cabbage')) {
      const steht = ernte && i >= 1 && i <= 6; /* schon, während sie sich vom Absetzen aufrichtet */ if (steht) Z.platz([...BEET.stuecke[j], 0]); else { const [x, z, a] = G.platz.korb; Z.platz([x + sin(a) * BEET.vor, z + cos(a) * BEET.vor, a]); } Z.teil('erntekorb', 0, 0, 0);
      if (steht) { const D = 20, k = erntemass(L.u); for (let n = 0; n < 4; n++) {
        const s = n + 2, f = i > s ? 1 : i === s && L.h ? L.los ? 0.45 + L.seit / D : 1 : 0; if (!f) break; const [kx, ky, kz] = KOPF[n]; if (f >= 0.84) { Z.platz([...BEET.stuecke[j], 0]); Z.teil('krautkopf', kx, ky, kz, n * 1.7 + 0.4, 0.2 * (n - 1), 0, KORBKOPF, KORBKOPF, KORBKOPF); continue; }
        // In ihrer Hand hoch, dann mit Schwung in den Korb neben ihr
        const at = G.platz[`kopf${n}${j}`], [hx, hy, hz] = krautgriff(min(f, 0.70)), t = klemm((f - 0.70) / 0.14);
        const a = at[2], dx = BEET.stuecke[j][0] - at[0], dz = BEET.stuecke[j][1] - at[1];
        // Im Korb liegen alle Köpfe im selben Bezugssystem, auch wenn sie
        // von vier verschiedenen Seiten hineingelegt werden.
        const vx = (dx + kx) * cos(a) - (dz + kz) * sin(a), vz = (dx + kx) * sin(a) + (dz + kz) * cos(a);
        const q = weich((f - 0.45) / 0.09), g = 1.28 - 0.22 * q - (1.06 - KORBKOPF) * weich(t);
        const X = 0.025 + (hx * k - 0.025) * q, Y = 0.05 + (hy * k - 0.175 - 0.05) * q, V = 0.32 + (hz * k - 0.32) * q;
        Z.platz(at); Z.teil('krautkopf', X + (vx - X) * t, Y + (ky - Y) * t + 0.072 * sin(PI * t), V + (vz - V) * t, n * 1.7 + 0.4 - a, 0.2 * (n - 1) * t, 0, g, g, g);
      } }
    }
    if (!inHand(u, 'eimer', 'bucket')) { const [x, z, a] = G.platz.eimer; Z.platz([x, z, a]); Z.teil('hofeimer', -0.165, 0, 0.11, 0.3); }
  },
};

// ---------- Schäferei ----------
const NACH = [900, 1900]; // Takte nach der Schur, bis die Wolle halb und bis sie ganz nachgewachsen ist
// Fassung des Schafs i: beim Scheren wird es auf jeder Seite nach der Hälfte schmaler
export function schur(w, b, i, T) {
  const a = b.an[i], t = T - (a.sch ?? -1e6), da = t < NACH[0] ? 2 : t < NACH[1] ? 1 : 0, G = a.r ? gewerkVon(w, b) : null; if (!G?.treib) return da; const L = lage(w, b, G, null, T); if (!L.u || L.u.id !== a.r) return da; const f = L.i > 4 ? 2 : L.i === 4 ? 1 + min(1, L.t / max(1, L.n)) : L.i === 3 ? min(1, L.t / max(1, L.n)) : 0; return max(da, f >= 1.5 ? 2 : f >= 0.5 ? 1 : 0);
}
const schafbild = {
  zeichne(Z, b, G, w, T) {
    const L = lage(w, b, G, null, T), u = L.u || w.unit(b.ws?.[0]), i = L.u ? L.i : -1, f = L.n ? min(1, L.t / L.n) : 0, stueck = (n, x, y, z, s, o = 0) => Z.teil('flocke', x, y, z, n * 2.1 + o, 0.3 * sin(n * 5), 0, s, s * 0.62, s);
    // Vlies am Boden: Es fällt neben dem Schaf herunter und wird zu einem Haufen, dann rollt er es zusammen
    const M = i === 3 ? f * 0.5 : i === 4 ? 0.5 + f * 0.5 : i === 5 ? 1 : 0; Z.platz(G.platz.schur);
    if (M > 0.02) { const roll = i === 5 ? weich(f * 1.25) : 0, n = 7; for (let k = 0; k < n; k++) { const g = klemm(M * n - k); if (g <= 0) break; const a = k * 2.4, R = 0.17 * Math.sqrt(k / n) * (1 - roll); stueck(k, cos(a) * R * 1.35, -0.02 + 0.055 * roll * 0.4 + (k > 3 ? 0.035 : 0), SCHUR.rolle + 0.035 + sin(a) * R, 0.115 * g * (1 - 0.95 * roll)); } if (roll > 0.15) Z.teil('vliesrolle', 0, 0.075, SCHUR.rolle + 0.03, 0, 0, PI / 2, roll, 0.55 + 0.45 * roll, roll); }
    if (i === 6 && !inHand(u, 'vlies')) Z.teil('vliesrolle', 0, 0.075, SCHUR.rolle + 0.03, 0, 0, PI / 2);
    // Der Sack: leer hängt er in sich zusammen, mit dem Vlies wird er prall, beim Stampfen sackt es noch einmal ein
    if (!inHand(u, 'tuch', 'wool')) { const [x, z] = SCHUR.sack, voll = i === 8 ? 0.72 + 0.28 * f : i === 9 ? 1 : i === 7 && !L.u.carry && L.los ? 0.72 : 0, druck = i === 8 && L.los ? 0.05 * max(0, 1 - L.seit / 4) : 0; Z.platz([x, z, 0]); if (voll < 1) { const auf = i === 0 && L.los ? weich((L.t - 3) / 3) : 1; /* er zieht ihn auf */ Z.teil('leersack', 0, 0, 0, 0.4, 0, 0, 1 - 0.1 * voll, (0.62 + 0.5 * voll - druck) * (0.35 + 0.65 * auf), 1 - 0.1 * voll); if (voll) {
      // Vom Griff am Rand in den Sack, erst beim Stampfen löst sich die Rolle.
      const hinein = i === 7 ? weich((L.t - L.n / 2) / 3) : 1;
      const offen = i === 8 ? weich(f * 3) : 0;
      if (offen < 1) Z.teil('vliesrolle', 0, 0.367 - 0.118 * hinein - druck, 0, 0, 0, PI / 2, 1 - offen, 1 - 0.33 * hinein, 1 - offen);
      if (offen) stueck(1, 0, 0.17 + 0.09 * voll - druck * 0.4, 0, 0.12 * offen);
    } } else Z.teil('wollsack', 0, 0, 0, 0.2); }
  },
};
// ---------- Schweinehof ----------
const SATT = 260; // Takte, bis der Trog leer gefressen ist
const schweinebild = {
  zeichne(Z, b, G, w, T) {
    const L = lage(w, b, G, null, T), u = L.u || w.unit(b.ws?.[0]), i = L.u ? L.i : 99, f = L.n ? min(1, L.t / L.n) : 0, t = T - (b.fut ?? -1e6), [kx, kz] = SCHWEIN.klotz, y = SCHWEIN.hoch;
    if (!inHand(u, 'eimer', 'eimerVoll')) { Z.platz([...SCHWEIN.eimer, 0]); Z.teil('hofeimer', 0, 0, 0, 0.5); }
    // Er kippt den Trank am rechten Ende hinein, von dort läuft er durch den Trog. Vorher ist der Trog leer, auch wenn die Schweine schon kommen
    const guss = i < 2 ? 0 : i === 2 ? weich((f - 0.39) / 0.25) : 1; if (t < SATT && guss > 0) { const k = guss * (1 - weich((t - 60) / (SATT - 60))), l = 0.25 + 0.75 * weich(guss * 1.3); Z.platz([...SCHWEIN.trog, 0]); Z.teil('trank', 0.60 * (1 - l), 0.236 + 0.032 * k, 0, 0, 0, 0, l * (0.9 + 0.1 * k), 1, 0.9 + 0.1 * k); }
    // Klotz: Hälfte, daraus Stück für Stück Fleisch auf dem Brett, die Haut bleibt liegen
    Z.platz([kx, kz, PI]); Z.teil('hackklotz', 0, 0, 0); const liegt = (i === 9 && !L.u.carry) || i === 10 || (i === 11 && !L.u.carry), n = i === 10 ? floor(4 * L.h / L.N + 1e-6) : i === 11 ? 4 : 0;
    if (liegt) { if (n < 4) Z.teil('schweinehaelfte', -0.016 * n, y + 0.045, 0.0, PI / 2, 0, 0, 1, 1, 1 - 0.23 * n); if (n) { Z.teil('fleischbrett', 0.02, y, 0.10); for (let j = 0; j < n; j++) Z.teil('fleisch', 0.02 + [-0.07, 0.07, -0.02, 0.05][j], y + 0.012 + (j > 1 ? 0.03 : 0), 0.10 + [0.02, 0.0, -0.03, 0.035][j], j * 1.9, 0, 0, 1, 1, 1, j * 0.3); } }
    if (i === 10 ? n >= 2 : i === 11 || (i > 11 && !!u && holtNoch(u, 'hide'))) Z.teil('hautrolle', -0.05, y, -0.11, 0.15);
    if (!(i === 10 && L.los)) Z.teil('beil', 0.17, y - 0.03, -0.06, 0.5, 0, -0.5);
  },
};

// ---------- Schwaighof ----------
const GLUT = [0.95, -1.62, 0]; // unter dem Kessel
const milchjoch = (Z, L, R) => { Z.teil('jochholz', 0, 0.215, -0.09); for (const [s, v] of [[-1, L], [1, R]]) if (v >= 0) { Z.teil('milcheimer', s * 0.315, 0, 0.012, s * 0.4); if (v) Z.teil('milchspiegel', s * 0.315, 0.112, 0.012); } }; // -1: der Eimer fehlt, 0 leer, 1 voll
// Nur der Eimer, den sie gerade tatsächlich anhebt, fehlt am Joch.
const MILCH = (i, dran) => i === 4 ? [1, 1] : i === 5 ? [dran ? -1 : 1, 1] : i === 6 ? [0, 1] : i === 7 ? [0, dran ? -1 : 1] : [0, 0];
const kuhbild = {
  zeichne(Z, b, G, w, T) {
    for (const [r, n] of [[0, 'A'], [1, 'B']]) {
      const L = lage(w, b, G, r, T), u = L.u, i = u ? L.i : 99, f = L.n ? min(1, L.t / L.n) : 0, a = b.an.find(q => u && q.r === u.id), dg = u ? (u.dg || 0) % 2 : 1;
      if (!inHand(u, 'jochLeer', 'milk')) { if (i >= 1 && i <= 3 && a?.joch) { Z.platz(a.joch); milchjoch(Z, i === 2 ? (f < 0.5 ? (L.los ? -1 : 0) : 1) : i === 3 ? 1 : 0, i === 2 ? (f < 0.5 ? 0 : L.los ? -1 : 1) : i === 3 ? 1 : 0); } else { Z.platz(G.platz['kessel' + n]); milchjoch(Z, ...MILCH(i, L.los)); } }
      // Käsebord: ein Fach mit reifen Laiben, eins für die jungen
      const [y, z] = KAESE.bord, mitte = G.platz['bord' + n][0], fach = KAESE.faecher[r];
      // Beide Bretter werden vor dem Körper über die Bordkante geschoben.
      // Zuerst rückt das frische zur Seite, dann das gereifte in Griffweite.
      if ((i === 10 && !u.carry) || i > 10) {
        const hin = i === 10 ? 0 : i === 11 ? weich(f * 2.5) : 1;
        Z.platz([mitte + (fach[dg] - mitte) * hin, z, 0]); Z.teil('formbrett', 0, y, 0);
      }
      if (i < 12 || (i === 12 && !u.carry)) {
        const her = i === 12 ? 1 : i === 11 ? weich((f - 0.60) * 2.5) : 0;
        Z.platz([mitte + (fach[1 - dg] - mitte) * (1 - her), z, 0]); Z.teil('laibbrett', 0, y, 0);
      }
    }
    const heiss = Z.r.heat || 0; /* 1: Das Feuer brennt, 0: nur noch ein Rest Glut, siehe KESSEL in buildings.js */ Z.platz(GLUT); Z.teil('asche', 0, 0.05, 0); if (heiss > 0) Z.teil('glut', 0, 0.051 - 0.02 * (1 - heiss), 0, 0, 0, 0, heiss ** 0.8, 1, heiss ** 0.8); /* sie leuchtet die ganze Umgebung an, deshalb zieht sie sich bis auf nichts zusammen */ Z.teil('glutrest', 0, 0.05, 0);
    if ((b.cyc || 0) % 3 || (b.ws || []).some(id => { const u = w.unit(id); return u && holtNoch(u, 'hide'); })) { Z.platz([...KAESE.stange, 0]); Z.teil('kuhhaut', 0, 0.62, 0); }
  },
};

// ---------- Weizenfeld ----------
// Welches Stück gehört zu einem Halm, und wann fällt er: Der Hieb geht von rechts nach links durch das Stück und von vorn nach hinten
export function kornstueck(x, z) { const j = max(0, min(3, floor((z + 3.8) / 1.9))), ost = x > 1.5 ? 1 : 0, r = j % 2 ? -1 : 1, st = j * 2 + (j % 2 ? 1 - ost : ost), [mx, mz] = KORN.mitte[st], vor = klemm(((x - mx) * r + KORN.halb[0]) / (2 * KORN.halb[0])), quer = klemm((-(z - mz) * r + KORN.halb[1]) / (2 * KORN.halb[1])); return { st, rang: 0.45 * vor + 0.55 * quer }; }
// Wie weit ist die Ernte? S: Schnitt je Stück 0 … 1, V: Garbe je Hälfte 0 … 1, 2 ist weggetragen, W: wer gerade an der Hälfte recht oder bindet, F: Stand der Rechnung (js/sim/ernte.js). Was gerade geschieht, läuft zwischen den Takten weiter
const fall = t => klemm((t - 1.8) / 11), teil = L => (L.wartet ? 0 : klemm(L.t / max(1, L.n))); // fall: von da an, wo das Blatt rechts ansetzt, bis er ausschwingt
const _S = new Float64Array(8), _V = new Float64Array(2), _W = [null, null], _ernte = { F: null, S: _S, V: _V, W: _W }, _R0 = [0, null, 0, 0, 0], _R1 = [0, null, 0, 0, 0], _RR = [_R0, _R1], _sp = new Sphere();
function ernte(w, b, G, T) {
  const F = feldstand(b); for (let i = 0; i < 8; i++) { const t = F.s[i]; _S[i] = t >= HIEB ? 1 : fall(t - 1); }
  _V[0] = F.v[0]; _V[1] = F.v[1]; _W[0] = _W[1] = null;
  for (const id of b.ws || []) {
    const u = w.unit(id), k = u?.inb === b.id ? amWerk(u)?.k : 0; if (!(k >= 2000 && k < 4000)) continue; const L = lage(w, { ws: [id] }, G, null, T, floor(k / 1000)), s = L.s; if (!s) continue;
    if (s.a === 'reap') { if (L.dran) _S[+s.p[4]] = max(_S[+s.p[4]], fall(L.los ? L.t : L.t - 1)); } else if (s.auf?.[0] === 'ware') { if (L.dran && GOODS[u.carry]) _V[seite(s.p)] = 2; } else if (s.p !== 'seile' && s.p !== 'sense') { _W[seite(s.p)] = L; if (s.a === 'binden' && L.dran) _V[seite(s.p)] = max(_V[seite(s.p)], teil(L)); }
  }
  _ernte.F = F; return _ernte;
}
export function kornstand(w, b, G, F, T) { const { S } = ernte(w, b, G, T); return F.P.filter(p => S[p.st] < 1 && p.rang * 0.94 + 0.05 >= S[p.st]); }
// Wie weit ist Hälfte g gerecht? [Kacheln, wo der Haufen liegt: null keiner, 1 vor dem, der gerade daran ist, sonst [x, z, Blick]]. leib: [x, z, Blick] örtlich, wie man ihn sieht, zug: Er schiebt gerade
function rechen({ F, V, W }, G, g, leib, zug, out) {
  const L = W[g], r = F.r[g], hat = V[g] < 1 && (r > 0.05 || L?.dran) ? F.o[g] || null : null;
  if (!L || r >= KORN.haelfte) { out[0] = r; out[1] = hat && (L?.dran || zug) ? 1 : hat; return; }
  if (zug) { out[0] = !F.o[g] || gabel(g, F.o[g]) < r - 1e-3 ? r /* was er schon herangeholt hat, liegt noch vor der Gabel */ : max(r - 0.35, min(r, gabel(g, leib))); out[1] = hat && 1; return; }
  out[0] = L.dran && !L.wartet && L.s.p.startsWith('schwad') ? max(r, rechts(G, L.s.p, teil(L))) : r; out[1] = hat && L.dran ? 1 : hat;
}
const _leib = [0, 0, 0];
const kornbild = {
  zeichne(Z, b, G, w, T) {
    let sense = false; if (b.ws) for (let i = 0; i < b.ws.length; i++) { const u = w.unit(b.ws[i]); if (u && (inHand(u, 'sense') || u.anim === 'wetzen')) { sense = true; break; } }
    if (!sense) { Z.platz(G.platz.sense); Z.teil('sensenblatt', 0, 0.02, 0.24); } if (b.ph !== 2) return;
    const E = ernte(w, b, G, T), { c, s } = Z.r, al = Z.view.alpha || 0;
    for (let g = 0; g < 2; g++) {
      const u = E.W[g]?.u, m = u && Z.view.leib?.get(u.id), da = m && abs(T - m.T) < 3, x = !u ? 0 : da ? m.x : u.ox + (u.x - u.ox) * al, z = !u ? 0 : da ? m.z : u.oz + (u.z - u.oz) * al, yaw = !u ? 0 : da ? m.yaw : u.yaw;
      _leib[0] = (x - b.cx) * c - (z - b.cz) * s; _leib[1] = (x - b.cx) * s + (z - b.cz) * c; _leib[2] = yaw - Z.r.yaw;
      const out = _RR[g]; rechen(E, G, g, _leib, !!u && imZug(w, u), out); out[2] = x; out[3] = z; out[4] = yaw; // wie man ihn sieht: Er dreht sich weich
    }
    // Schwade: drei Büschel je Stück. Was vor der Gabel liegt, liegt still, was sie erreicht, geht in den Haufen
    for (let r = 0; r < KORN.mitte.length; r++) { const e = E.S[r]; if (e <= 0.15) continue; Z.platz(KORN.mitte[r]); const weit = _RR[floor(r / 4)][0] - (r % 4) * 2 * KORN.halb[0] - KORN.halb[0]; for (let i = 0; i < 3; i++) if (e > 0.2 + i * 0.25) { const o = -KORN.halb[0] * 0.68 + i * 0.95, v = max(o - 0.48, weit), k = (o + 0.48 - v) / 0.96; if (k > 0.06) Z.teil('schwad', 0.12 * (i % 2) - 0.05, 0, (v + o + 0.48) / 2, (i - 1) * 0.12 * k, 0, 0, 0.55 + 0.45 * min(1, 2 * k), 0.7 + 0.3 * k, k, i * 0.3); } }
    for (let g = 0; g < 2; g++) { const [weit, wo, x, z, yaw] = _RR[g]; if (!wo || weit < 0.05) continue; const n = 0.36 + 0.60 * Math.sqrt(weit / KORN.haelfte), f = weich(E.V[g] * 1.2); if (f >= 1) continue; // vor der Gabel geht er her und wird größer, beim Binden wird er zur Garbe
      if (f) Z.platz(G.platz['bund' + g]); else if (wo === 1) Z.frei(x, b.y, z, yaw); else Z.platz(wo); Z.teil('haufen', 0, 0, KORN.gabel - 0.10 * f, 0, 0, 0, n * (1 - 0.6 * f), 0.8 * n + 0.2, n * (1 - 0.6 * f)); }
    for (let g = 0; g < 2; g++) { const k = E.V[g] > 1 ? 0 : weich(E.V[g] * 1.15 - 0.15); if (k > 0) { // Der Mäher schultert die erste Garbe zu zweit von der Gegenseite.
      // Die Ähren zeigen schon auf dem Boden wie bei hebS und LOADS.wheat.
      const vonDrueben = g === 0 && b.ws?.length > 1;
      Z.platz(G.platz[vonDrueben ? 'holt' : 'bund' + g]);
      Z.teil('korngarbe', 0, 0.083, KORN.garbe, 1.45 - PI / 2, 0, -PI / 2, 0.75 * k, 0.53 + 0.37 * k, 0.75 * k); } }
  },
};

// ---------- Dauerpflanzen ----------
// Handkorb am Boden, voll: Name des Haufens darin
const handkorb = (Z, x, z, voll) => { Z.teil('handkorb', x, 0, z); if (voll) Z.teil(voll, x, 0.078, z, 0, 0, 0, 0.66, 0.8, 0.66); };
// Was er auskippt, fällt aus dem Handkorb in das, was vor ihm steht. y: so hoch liegt es dann. Rückgabe: wie voll es schon ist
// Austritt am unteren Rand des gekippten Handkorbs in hebAK. Auch
// über der erhöhten Hopfenhorde fällt die Ernte von oben auf die Fläche.
const KIPPT = 4.2;
function guss(Z, form, u, y, z = 0.255) {
  const t = u.anim === 'heb' ? Z.T - u.at : u.carry === 'handkorb' ? 10 : 0;
  const k = erntemass(u), h = 0.572 * k, v = 0.277 * k;
  for (let i = 0; i < 6; i++) {
    const f = (t - KIPPT - i * 0.27) / 2.05;
    if (f > 0 && f < 1) Z.teil(form, 0.025 * k * (1 - f) + 0.035 * sin(i * 2.4), h + (y - h) * f * f, v + (z + 0.045 * cos(i * 2.4) - v) * f, i * 2, f * 3, 0);
  }
  return klemm((t - KIPPT - 1.65) / 1.75);
}
const steht = (Z, u, at) => { if (!inHand(u, 'handkorb', 'handapfel', 'handtraube', 'handdolde')) handkorb(Z.platz(at), ...ARM); };
// Hopfen und Wein: die Kiepe am Boden, leer oder gefüllt, daneben der Handkorb. Beim Hopfen kippt er zuerst auf die Horde und nimmt dort gedarrten auf
const kiepenbild = {
  zeichne(Z, b, G, w, T) {
    const L = lage(w, b, G, null, T, b.ph || 0), da = b.ph === 2 && L.u, u = da ? L.u : w.unit(b.ws?.[0]), i = da ? L.i : 0, hopfen = b.t === 'hopyard', voll = hopfen ? 7 : 5, haufen = hopfen ? 'doldenhaufen' : 'traubenhaufen', stueck = hopfen ? 'dolde' : 'weintraube'; steht(Z, u, G.platz.fuellen);
    if (hopfen && i >= 5 && i < 9) { Z.platz(G.platz.horde); const f = i === 5 ? guss(Z, 'dolde', u, 0.46, 0.42) : 1, weg = i === 5 ? 0 : i === 6 ? min(1, L.t / L.n) : 1; if (f > 0 && weg < 1) Z.teil(haufen, 0, 0.44, 0.42, 0, 0, 0, f * (1 + 0.7 * weg), f * (1 - 0.9 * weg), f * (1 + 0.7 * weg)); }
    if (inHand(u, 'kiepe', hopfen ? 'hops' : 'grape')) return; let f = i > voll ? 1 : 0; if (i === voll) f = guss(Z.platz(G.platz.fuellen), stueck, u, 0.27, 0.29);
    Z.platz([...(hopfen ? KIEPE.hopfen : KIEPE.wein0), hopfen ? N : 0]); Z.teil('kiepe', 0, 0, 0); if (f > 0) Z.teil(haufen, 0, 0.275 - 0.05 * (1 - f), 0, 0, 0, 0, 0.8 + 0.2 * f, 0.4 + 0.6 * f, 0.8 + 0.2 * f);
  },
};
const obstbild = {
  zeichne(Z, b, G, w, T) {
    const L = lage(w, b, G, null, T, b.ph || 0), da = b.ph === 2 && L.u, i = da ? L.i : 0, u = da ? L.u : w.unit(b.ws?.[0]); steht(Z, u, G.platz.korb); if (inHand(u, 'korb', 'apple')) return;
    Z.platz(G.platz.korb); const f = i === 4 ? guss(Z, 'apfel', u, 0.10) : i > 4 ? 1 : 0; Z.teil('erntekorb', 0, 0, 0.255); if (f > 0) Z.teil('apfelhaufen', 0, 0.088, 0.255, 0, 0, 0, 0.7 + 0.3 * f, 0.4 + 0.6 * f, 0.7 + 0.3 * f);
  },
};

// ---------- Fischer, Zeidler ----------
function fischkorb(Z, y, z, n) {
  Z.teil('erntekorb', 0, y, z);
  for (let i = 0; i < n; i++) { const [x, h, v, a] = FANG[i]; Z.teil('fisch', x, y + h, z + v, a); }
}
function fang(Z, u) {
  const b = Z.b, w = Z.view.world;
  if (b.uferkorb || !uferFrei(w, w.idx(Z.x, Z.z))) return;
  const t = fangstand(u, u.anim === 'fish' ? Z.view.alpha || 0 : 1) * FANG.length, i = floor(t), g = t - i;
  fischkorb(Z, 0, 0.27, i + (g >= LAND ? 1 : 0));
  if (u.anim !== 'fish' || g < BISS || g >= LAND) return;
  const k = erntemass(u);
  amHaken(Z, t, k, wurfweite(w, b, k));
}

function amHaken(Z, t, k, weit, ab = 0) {
  // Bis zum Abhaken sitzt der Fisch mit dem Maul am Schwimmer. Danach
  // fällt er auf genau den freien Platz, an dem er später getragen wird.
  const i = floor(t), g = t - i, [dx, dy, dz, a] = FANG[i];
  const [x, y, z] = schwimmer(i + min(g, AB), k, Z.y, weit, ab);
  const f = klemm((g - AB) / (LAND - AB)), r = weich(f), kippen = -PI / 2 + 0.15 * sin(50 * (g - AB));
  Z.teil('fisch', x * (1 - r) + dx * r,
    (y - 0.105) * (1 - f * f) + dy * f * f,
    (z - 0.105 * cos(kippen)) * (1 - r) + (0.27 + dz) * r, a * r, kippen * (1 - r));
}

function freilassen(Z, t, f, k, weit) {
  const i = floor(f), g = f - i, K = korbstand(f < AB ? 0 : t);
  Z.teil('erntekorb', 0, K.y, K.z, 0, K.a);
  // Einen angebissenen Fisch am Wasser lösen. War er schon vom
  // Haken, beendet er den kurzen Fall in den Korb.
  if (g >= BISS && g < AB && t < RUTE_AB)
    amHaken(Z, f, k, weit, weich(t / RUTE_AB));
  const bis = g >= AB ? min(LAND, g + t * 0.04) : g;
  if (g >= AB && bis < LAND) amHaken(Z, i + bis, k, weit);
  for (let j = 0; j < i + (bis >= LAND ? 1 : 0); j++) {
    const [x, y, z, a] = FANG[j], start = 8.32 + (FANG.length - j - 1) * 0.27, v = klemm((t - start) / 3.2);
    if (v >= 1) continue;
    const A = korbstand(min(t, start)), h = A.y + y * cos(A.a) - z * sin(A.a), d = A.z + y * sin(A.a) + z * cos(A.a);
    Z.teil('fisch', x + 0.056 * j * v, h + (WATER_Y - Z.y - 0.12 - h) * v * v + 0.052 * sin(PI * v),
      d + (weit - d) * v, a * (1 - v), A.a * (1 - v) + 1.15 * v);
  }
}

// Die Kamera kann das Ufer sehen, während die Hütte außer Sicht ist.
function angelplatz(Z, b, w) {
  if (b.fx == null || !uferFrei(w, w.idx(b.fx, b.fz))) return;
  Z.frei(b.fx, w.hAt(b.fx, b.fz), b.fz, b.fy);
  const q = b.uferkorb, alt = q && w.unit(q.id), u = w.unit(b.ws?.[0]);
  const t = alt && amUfer(w, alt) === b ? Z.T - q.seit : UFERZEIT;
  const mann = t < UFERZEIT ? alt : u || alt, k = mann ? erntemass(mann) : 1, weit = wurfweite(w, b, k);
  Z.teil('angelbock', 0, 0, 0, 0, 0, 0, k, k, k);
  if (q) freilassen(Z, t, q.stand * FANG.length, k, weit);
  if (t < RUTE_AB || u?.anim === 'fish') return;
  Z.teil('uferangel', 0, 0, 0, 0, 0, 0, k, k, k);
  const { a, griff } = rute(0), [x, y, z] = schwimmer(0, k, Z.y, weit);
  const dx = x - griff[0] * k, dy = y + 0.03 * k - (griff[1] + 1.215 * cos(a)) * k, dz = z - (griff[2] + 1.215 * sin(a)) * k;
  const l = Math.hypot(dx, dy, dz);
  Z.teil('angelschnur', x, y + 0.03 * k, z, Math.atan2(-dx, -dz), Math.acos(-dy / l), 0, k, l, k);
  Z.teil('schwimmer', x, y, z, 0, 0, 0, k, k, k);
}
const fischbild = { weit: 1, frei: angelplatz, zeichne(Z, b, G, w, T) {
  const L = lage(w, b, G, null, T), u = L.u || w.unit(b.ws?.[0]);
  if (b.uferkorb && b.fx != null && uferFrei(w, w.idx(b.fx, b.fz)) || inHand(u, 'korb', 'fish')) return;
  const voll = L.u && (L.i > 0 || L.t > 0), putzt = L.i === 1 && L.n;
  Z.platz(G.platz.korb); fischkorb(Z, 0.405, 0.352, !voll ? 0 : FANG.length - (putzt ? 1 : 0));
  if (putzt) { Z.platz(G.platz.tisch); Z.teil('fisch', ...putzfisch(L.t / L.n)); }
} };
const bienenbild = { zeichne(Z, b, G, w, T) {
  const L = lage(w, b, G, null, T), u = L.u || w.unit(b.ws?.[0]), i = L.u ? L.i : 99, r = L.u ? floor(L.k / 100) % 10 : 0, f = L.n ? min(1, L.t / L.n) : 0, stand = G.platz[['hinten', 'rechts', 'links'][r]];
  if (!inHand(u, 'schuessel', 'waben')) { const dort = i >= 1 && i <= 4; if (dort) Z.platz(stand); else Z.platz(G.platz.tisch); const y = dort ? 0 : 0.462, z = 0.255 + (dort ? 0 : 0.10); Z.teil('wabenschuessel', 0, y, z); const n = dort ? (i === 3 ? floor(3 * f) : i > 3 ? 3 : 0) : i === 5 ? 3 : i === 6 ? 3 - floor(3 * f) : 0; for (let k = 0; k < n; k++) Z.teil('wabenstueck', [-0.03, 0.035, 0][k], y + 0.032 + 0.022 * (k > 1 ? 1 : 0), z + [0.01, -0.02, 0.015][k], k * 1.3); }
  // Was er gepresst hat: Honig im Topf, Wachs in der Kiste
  if (i === 7 || i === 8 && !inHand(u, 'wax')) {
    const wachs = i === 7 ? floor(3 * f + 0.3) : 3;
    Z.platz(G.platz.wachs); Z.teil('wachskiste', 0, 0.462, 0.33);
    for (let k = 0; k < wachs; k++) Z.teil('wachsscheibe', [-0.062, 0.050, 0.050][k], 0.476, 0.33 + [0, 0.03, -0.035][k]);
    if (mitHonig(u)) {
      const stelle = i === 7 ? weich((f - 0.78) / 0.22) : 1;
      Z.teil('honigtopf', 0.177 - 0.147 * stelle, 0.462 + 0.063 * stelle + 0.083 * sin(PI * stelle), 0.33);
    }
  }
} };

// ---------- Jäger ----------
const jagdbild = { zeichne(Z, b, G, w, T) {
  const L = lage(w, b, G, null, T), u = L.u || w.unit(b.ws?.[0]), i = L.u ? L.i : 99, f = L.n ? min(1, L.t / L.n) : 0, y = 0.502, z = 0.334; Z.platz(G.platz.tisch); const n = i === 2 ? floor(4 * L.h / L.N + 1e-6) : i === 3 && !inHand(u, 'meat', 'venison') ? 4 : 0;
  const ab = i === 1 ? weich((f - 0.46) / 0.26) : 0;
  if ((i === 0 && L.t > 0 && !inHand(u, 'venison')) || i === 1 && ab < 1) amTisch(Z, u, y, z, 1 - ab);
  if (ab || i === 2 && n < 4) {
    const k = i === 2 ? 1 : ab;
    Z.teil('wildfleisch', 0, y + 0.06, z, -PI / 2, 0, 0, k, k, (1 - 0.2 * n) * k);
  }
  if (n === 4) fleischbrett(Z, y, 0);
  else if (n) { Z.teil('fleischbrett', 0.03, y, z - 0.06); for (let j = 0; j < n; j++) Z.teil('fleisch', 0.03 + [-0.07, 0.07, -0.02, 0.05][j], y + 0.012 + (j > 1 ? 0.03 : 0), z - 0.06 + [0.02, 0.0, -0.03, 0.035][j], j * 1.9); }
  if ((i === 1 && f > 0.6) || i === 2 || i === 3 || (i > 3 && !!u && holtNoch(u, 'hide') && !inHand(u, 'hide'))) Z.teil('wilddecke', -0.16, y, z + 0.02, 0.2);
  if ((n === 4 || i >= 3) && u && holtNoch(u, 'venison') && !inHand(u, 'venison')) {
    fleischbrett(Z, y, 1);
  }
} };

// Was sie unterwegs abstellen, bis sie wiederkommen
// Frisch gesetzt sieht der Baum noch genauso aus wie in seiner Hand. Dann wächst die Krone (js/render/flora.js) daraus hervor. Bäume kommen hinten an die Liste, die jungen stehen also am Ende. Alle zusammen zeichnet die erste Försterei
function jungpflanzen(Z, b, w) {
  if (w.blds.find(q => q?.t === 'forester' && q.prog >= 1) !== b) return; const fr = Z.view.frustum;
  for (let i = w.trees.length - 1; i >= 0; i--) { const t = w.trees[i]; if (t.g >= JUNG[1]) break; if (t.st) continue; const y = w.hAt(t.x, t.z); if (fr) { _sp.center.set(t.x, y, t.z); _sp.radius = 0.8; if (!fr.intersectsSphere(_sp)) continue; } const k = 1 + 0.9 * klemm((t.g - 0.06) / (JUNG[1] - 0.06)), a = weich((JUNG[1] - t.g) / 0.05); Z.frei(t.x, y, t.z, hash2(floor(t.x), floor(t.z), 3) * 6.28); Z.teil('setzling', 0, -0.085 * k, 0, 0, 0, 0, k * a, k, k * a); }
}
// Das vorderste Pflanzloch bleibt leer, bis er den nächsten Ballen
// aussticht. Beim Heben steht der Wurzelballen genau vor beiden Händen.
const forstbild = {
  weit: 1, frei: jungpflanzen,
  zeichne(Z, b, G, w, T) {
    const L = lage(w, b, G, 0, T), u = w.unit(b.ws?.[0]);
    if (inHand(u, 'sapling')) return;
    const k = !u || L.u && L.i === 1 ? 1 : L.i === 0 && L.los ? weich(L.t / 10) : 0;
    if (k > 0) Z.platz(G.platz.beet).teil('setzling', 0, 0.055 * (1 - k), 0.26, 0, 0, 0, k, k, k);
  },
};
export const HOFSTEHT = { sapling: Z => Z.teil('setzling', 0, 0, 0.26), handkorb: Z => handkorb(Z, ...ARM), handapfel: Z => handkorb(Z, ...ARM, 'apfelhaufen'), handtraube: Z => handkorb(Z, ...ARM, 'traubenhaufen'), handdolde: Z => handkorb(Z, ...ARM, 'doldenhaufen'),
   kiepe: Z => Z.teil('kiepe', 0, 0, -KIEPE.hinter), korb: Z => Z.teil('erntekorb', 0, 0, 0.255), fish: (Z, n, o, u) => fang(Z, u) /* ein Fisch nach dem anderen */, schuessel: Z => Z.teil('wabenschuessel', 0, 0, 0.255), waben: Z => { Z.teil('wabenschuessel', 0, 0, 0.255); for (let k = 0; k < 3; k++) Z.teil('wabenstueck', [-0.03, 0.035, 0][k], 0.032 + 0.022 * (k > 1 ? 1 : 0), 0.255 + [0.01, -0.02, 0.015][k], k * 1.3); }, jochLeer: Z => milchjoch(Z, 0, 0), milk: Z => milchjoch(Z, 1, 1), eimerVoll: Z => Z.teil('hofeimer', -0.165, 0, 0.11, 0.3), vlies: Z => Z.teil('vliesrolle', 0, 0.075, 0.255, 0, 0, PI / 2), sense: Z => Z.teil('sensenblatt', 0, 0.02, 0.24), tuch: Z => Z.teil('leersack', 0, 0, 0.26, 0, 0, 0, 1, 0.3, 1), eimer: Z => Z.teil('hofeimer', -0.165, 0, 0.11, 0.3), bucket: Z => Z.teil('hofeimer', -0.165, 0, 0.11, 0.3) };
export const HOFBILDER = { cabbage: krautbild, piggery: schweinebild, dairy: kuhbild, wheat: kornbild, orchard: obstbild, fisher: fischbild, hunter: jagdbild, forester: forstbild /* was er draußen abstellt, den Setzling, und was er schon gesetzt hat */, hopyard: kiepenbild, vineyard: kiepenbild, bees: bienenbild, sheep: schafbild };
