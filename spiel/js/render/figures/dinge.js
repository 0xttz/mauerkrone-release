// Was in den Werkstätten liegt und steht, während keiner es in der Hand hat. Dieselben Stoffe wie bei Werkzeug und Last (props.js), damit beim Zugreifen kein Farbton springt.
// DINGE: einzelne Stücke, aufrecht, Ursprung unten in der Mitte, gezeichnet mit FigureView.stueck(). TEILE: Lasten, die halb voll sind (ein Brett mit vier von acht Laiben), gezeichnet mit FigureView.ruht()
import { lin, LAY } from './mesh.js';
import { B } from './rig.js';
import { wo } from './body.js';
import { HOLZ } from './farben.js';
import { ASH, IRON, DARK, GLOW, front, onSh, inZange, LOADS, bucket, knaeuel, geflecht, axeHead, shaft, bund, KRAUTGRUEN, KRAUTDUERR, spule } from './props.js';

const x1 = f => m => m.on(B.X1, f), TEIG = { c: lin('#efe3c6'), lay: LAY.PLAIN }, KRUSTE = ['#96693c', '#855a32', '#a57a4a', '#8c6238'].map(lin);
export const BROT = [[-0.075, 0.032, -0.03], [0.02, 0.032, -0.035], [0.095, 0.030, 0.015], [-0.035, 0.032, 0.042], [0.045, 0.034, 0.045], [0.0, 0.070, 0.0], [-0.055, 0.066, 0.005]]; // wie LOADS.bread
const brett = (m, b, fn) => front(m, m => { m.move(0, -0.045, 0.062); m.box(0, 0, 0, b, 0.012, 0.18, wo(HOLZ.hell)); fn?.(m); });
// Auf dem Sägebock und am Hackklotz: der Stamm mit n Schnitten, daneben Bohlen, die dazukommen
const stamm = (m, n) => onSh(m, m => { m.move(0, 0.032, 0.02); m.rotX(Math.PI / 2); const L = 0.84 / (n + 1); for (let i = 0; i <= n; i++) { const a = -0.42 + i * L + (i ? 0.008 : 0), b = -0.42 + (i + 1) * L - (i < n ? 0.008 : 0); m.loft([[a, 0], [a + 0.0005, 0.055], [b - 0.0005, 0.055], [b, 0]], { c: lin('#5c4a39'), lay: LAY.BARK, us: 0.7, n: 8, crease: 0.6, paint: j => (j === 1 ? null : { c: lin('#a8956e'), lay: LAY.TIMBER }) }); } });
export const TEILE = {
  stamm1: { mode: 'S', make: m => stamm(m, 1) }, stamm2: { mode: 'S', make: m => stamm(m, 2) }, scheite2: { mode: 'S', make: m => onSh(m, m => { m.move(0, 0.022, 0.02); for (const x of [-0.036, 0.036]) m.box(x, -0.018, x * 0.4, 0.066, 0.026, 0.72, wo(x < 0 ? HOLZ.hell : HOLZ.esche)); }) },
  geflecht1: { mode: 'F', make: m => front(m, m => geflecht(m, 0.10, 0.10)) }, geflecht2: { mode: 'F', make: m => front(m, m => geflecht(m, 0.20, 0.16)) },
  ...Object.fromEntries([1, 2, 3, 4, 5].map(n => ['garn' + n, { mode: 'F', make: m => front(m, m => knaeuel(m, n)) }])),
  weinfass: { mode: 'S', make: m => LOADS.wine.make(m) },
  stabrot: { mode: 'F', make: m => inZange(m, { c: lin('#7a2a14'), lay: LAY.EMBER }) }, // halb warm
  drahtglut: { mode: 'F', make: m => spule(m, GLOW, 2) }, drahtrot: { mode: 'F', make: m => spule(m, { c: lin('#7a2a14'), lay: LAY.EMBER }) }, // der Stab wird zu Draht
  brett: { mode: 'F', make: m => brett(m, 0.28) },
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].flatMap(n => [
    ['teig' + n, { mode: 'F', make: m => brett(m, 0.29, m => { for (let i = 0; i < n; i++) m.ball(-0.102 + (i % 4) * 0.068, 0.026, i < 4 ? -0.042 : 0.042, 0.030, 0.022, 0.032, { ...TEIG, n: 6, nv: 3 }); }) }],
    ['brot' + n, { mode: 'F', make: m => brett(m, 0.27, m => BROT.slice(0, n).forEach(([x, y, z], i) => m.ball(x, y, z, 0.047, 0.030, 0.036, { c: KRUSTE[i % 4], lay: LAY.PLAIN, n: 7, nv: 4 }))) }],
  ])),
};
export const DINGE = {
  schwimmeimer: x1(m => { m.push(); m.rotX(0.22); bucket(m, 0, 1.05, null); m.pop(); }), // treibt im Becken des Brunnens
  // Holzfäller: Scheit auf dem Klotz, ganz und in zwei Hälften, die Axt im Klotz, Säge am Bock
  klotzholz: x1(m => { m.loft([[0, 0.050], [0.10, 0.047]], { c: lin('#5c4a39'), lay: LAY.BARK, us: 0.6, n: 8 }); m.loft([[0.10, 0.047], [0.1005, 0]], { c: lin('#a8956e'), lay: LAY.TIMBER, n: 8, crease: 3 }); }), halbholz: x1(m => { m.loft([[0, 0.046, 0.026], [0.10, 0.043, 0.024]], { c: lin('#8a7452'), lay: LAY.TIMBER, us: 0.6, n: 6, cap: 'tb' }); }),
  axtklotz: x1(m => { m.push(); m.move(0.02, 0.02, 0); m.rotZ(-0.95); m.rotX(Math.PI); m.move(0, -0.38, 0); shaft(m, -0.05, 0.40, 0.0125, { r1: 0.0135 }); axeHead(m, 0.362); m.pop(); }),
  feuerhaken: x1(m => { m.push(); m.rotX(-0.20); m.move(0, 0.50, 0); m.rod(0, -0.50, 0, 0, 0.46, 0, 0.0125, { ...ASH, n: 5 }); m.rod(0, 0.46, 0, 0, 0.58, 0, 0.008, { ...IRON, n: 4 }); m.rod(0, 0.52, 0, 0, 0.47, 0.055, 0.007, { ...IRON, n: 4 }); m.box(0, 0.43, 0, 0.03, 0.05, 0.03, IRON); m.pop(); }),
  stoessel: x1(m => { m.push(); m.move(0, 0.38, 0); m.rod(0, -0.33, 0, 0, 0.17, 0, 0.0125, { ...ASH, n: 5 }); m.loft([[-0.400, 0.030], [-0.385, 0.036], [-0.320, 0.034], [-0.310, 0.014]], { ...wo(HOLZ.eiche), n: 7, cap: 'tb' }); m.pop(); }),
  krauthaufen: x1(m => { for (let i = 0; i < 5; i++) m.blob(Math.cos(i * 2.4) * 0.035, 0.012, Math.sin(i * 2.4) * 0.035, 0.030, { c: lin(KRAUTDUERR[i % 3]), lay: LAY.LEAF, nu: 6, nv: 3, noise: 0.25, sq: 0.6 }); }),
  bundfrisch: x1(m => { m.push(); m.rotX(Math.PI); bund(m, KRAUTGRUEN, 1.25); m.pop(); }), bundtrocken: x1(m => { m.push(); m.rotX(Math.PI); bund(m, KRAUTDUERR, 1.25); m.pop(); }), bundliegt: x1(m => { m.push(); m.rotZ(1.35); m.move(0.02, 0, 0); bund(m, KRAUTGRUEN); m.pop(); }),
  pfeil: x1(m => { m.rod(0, 0, -0.22, 0, 0, 0.18, 0.006, { ...ASH, n: 4 }); m.rod(0, 0, 0.18, 0, 0, 0.22, 0.008, { ...IRON, r1: 0.001, n: 4 }); for (const a of [0, 2.1, 4.2]) m.box(Math.sin(a) * 0.012, Math.cos(a) * 0.012 - 0.008, -0.19, 0.006, 0.018, 0.06, { c: lin('#e8dfc8'), lay: LAY.PLAIN }); }),
  // glühendes Eisen auf dem Amboss, quer vor dem Schmied: erst Stab, dann breiter und länger
  glut0: x1(m => m.box(0.02, 0, 0, 0.20, 0.020, 0.026, GLOW)), glut1: x1(m => m.box(0.02, 0, 0, 0.26, 0.016, 0.034, GLOW)), glut2: x1(m => m.box(0.02, 0, 0, 0.32, 0.012, 0.040, { c: lin('#c8501e'), lay: LAY.EMBER })),
  mehlhaufen: x1(m => m.blob(0, 0, 0, 0.115, { c: lin('#fbf4e2'), lay: LAY.PLAIN, half: true, sq: 0.55, nu: 11, nv: 4, noise: 0.10 })),
  teigballen: x1(m => m.blob(0, 0, 0, 0.118, { ...TEIG, half: true, sq: 0.80, nu: 11, nv: 4, noise: 0.05 })),
  teigling: x1(m => m.ball(0, 0.020, 0, 0.030, 0.022, 0.032, { ...TEIG, n: 6, nv: 3 })), laib: x1(m => m.ball(0, 0.026, 0, 0.047, 0.030, 0.036, { c: KRUSTE[0], lay: LAY.PLAIN, n: 7, nv: 4 })),
  // an die Wand gelehnt, die Wand liegt in Richtung -z
  schieber: x1(m => { m.rod(0, 0, 0, 0, 0.84, -0.20, 0.0125, { ...ASH, n: 5 }); m.push(); m.move(0, 0.80, -0.19); m.rotX(-0.234); m.box(0, 0, 0, 0.130, 0.20, 0.012, wo(HOLZ.hell)); m.pop(); }),
  haken: x1(m => { m.rod(0, 0, 0, 0, 0.30, -0.07, 0.0125, { ...DARK, n: 5 }); m.rod(0, 0.30, -0.07, 0, 0.86, -0.205, 0.0075, { ...IRON, n: 4 }); m.rod(0, 0.86, -0.205, 0, 0.87, -0.13, 0.0085, { ...IRON, n: 4 }); }),
};
