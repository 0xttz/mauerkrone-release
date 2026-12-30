// Hauptburgen der Burgherren, Teil 1: Zwieselbrüder, Gerwig, Volkmar. Format und Regeln stehen in kern.js
//   zwiesel   zwei gleich hohe Wohntürme, zwei Hallen, zwei Treppen, dazwischen eine Brücke, die seit elf Jahren zugemauert ist
//   gerwig    halb fertiger Bergfried mit Tretradkran auf der Krone, daneben ein Palas, dem vorn das Dach fehlt
//   volkmar   ein einziger Würfel genau in der Achse, Lisenen und Fenster im gleichen Abstand, ein gerader Aufgang
// Aufbau: 1. Stoffe und gemeinsame Teile   2. Zwieselbrüder   3. Gerwig   4. Volkmar
import { LAY, lin } from '../kit.js';
import { P } from '../palette.js';
import { S, KAPPE, EISEN, BO, mix, dim, q4, kiste, seiten, vieleck, stab, balken, wand, mauer4, sockel, eckquader, gurt, bogenfenster, biforium, bogentuer, spalt, bogenpunkte, zinnenkranz, zelt, leiter, bohlen, fahne, fackel, wappen, lagerfeuer, ziehbrunnen, staender, verwittern, stamm } from './burg.js';

const PI = Math.PI, { sin, cos, min, max, abs, round, hypot, atan2 } = Math;

// ---------- 1. Stoffe und gemeinsame Teile ----------
const SCHINDEL = { c: mix(P.shingle, P.oak, 0.22), lay: LAY.SHINGLE }, STROH = { c: P.thatch, lay: LAY.THATCH }, BLEI = { c: mix(P.slate, P.stoneDark, 0.25), lay: LAY.SLATE };
const BOHLE = { c: S.board, lay: LAY.PLANKS }, GRAU = { c: P.woodGrey, lay: LAY.PLANKS }, HELL = { c: P.woodPale, lay: LAY.TIMBER }, BRUCH = { c: P.rubble, lay: LAY.RUBBLE }, KERN = { c: S.core, lay: LAY.RUBBLE }, LOCH = { c: P.dark, noAO: true }, ERDE = { c: P.dirt, lay: LAY.SOIL, noAO: true };
const warm = mix(S.stone, S.warm, 0.7), kuehl = mix(S.stone, lin('#8d8b85'), 0.55);
const boden = (m, x0, x1, z0, z1, y, o) => q4(m, x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, { noAO: true, ao: 0.95, ...o });
// Mauerzug von a nach b. o: t Dicke, c, lay, krone 'platte' | 'dach' | 'roh'
function zug(m, ax, az, bx, bz, h, o = {}) {
  const L = hypot(bx - ax, bz - az), t = o.t || 0.28, st = { c: o.c || S.stone, lay: o.lay ?? LAY.RUBBLE }; m.at((ax + bx) / 2, 0, (az + bz) / 2, atan2(az - bz, bx - ax), m => {
    kiste(m, -L / 2, L / 2, -0.35, h, -t / 2, t / 2, { ...st, topO: KERN }, o.krone === 'roh' ? 'b' : 'bt'); if (o.krone === 'dach') m.gable(0, h, 0, L, t, 0.24, { ...SCHINDEL, ov: 0.1, og: 0.02, th: 0.05, ridge: false, gable: st }); else if (o.krone !== 'roh') kiste(m, -L / 2, L / 2, h, h + 0.07, -t / 2 - 0.045, t / 2 + 0.045, KAPPE, '');
  });
}
// Pfeiler mit Deckplatte
const pfeiler = (m, x, z, b, h, o = {}) => { kiste(m, x - b / 2, x + b / 2, -0.35, h, z - b / 2, z + b / 2, { c: o.c || S.stone, lay: o.lay ?? LAY.ASHLAR }, 'bt'); kiste(m, x - b / 2 - 0.05, x + b / 2 + 0.05, h, h + 0.09, z - b / 2 - 0.05, z + b / 2 + 0.05, KAPPE, ''); };
// Reihe aus Pfählen von a nach b
function pfaehle(m, ax, az, bx, bz, h) { const L = hypot(bx - ax, bz - az), n = round(L / 0.2); for (let i = 0; i <= n; i++) stamm(m, ax + (bx - ax) * i / n, az + (bz - az) * i / n, -0.1, h + 0.12 * m.rnd(), 0.093, { seg: 5, sp: 0.16 }); }
// Freitreppe aus Blockstufen, steigt nach -z von z0 (Boden) nach z1 (Höhe Y)
function stufen(m, x0, x1, z0, z1, Y, o = {}) { const n = max(3, round(Y / 0.2)), d = (z0 - z1) / n; for (let i = 0; i < n; i++) kiste(m, x0, x1, 0, Y * (i + 1) / (n + 1), z0 - d * (i + 1) - 0.01, z0 - d * i, { c: o.c || S.stone, lay: LAY.ASHLAR, topO: { c: dim(S.cap, 0.95 + 0.15 * m.rnd()), lay: LAY.PLAIN } }, 'bn' + (o.zu || '')); }
// Schornstein mit Rauch
const schlot = (m, x, y, z, h) => m.chimney(x, y, z, h, { c: P.rubble, t: 0.34 });

// Vorkragendes Obergeschoss aus Bohlen auf Knaggen, e = halbe Breite, h = halbe Breite des Schafts darunter
function obergeschoss(m, h, e, y0, y1) {
  seiten(m, m => {
    for (const x of [-h + 0.12, 0, h - 0.12]) { balken(m, x, y0 - 0.02, h - 0.2, x, y0 - 0.02, e + 0.1, 0.13); stab(m, x, y0 - 0.55, h, x, y0 - 0.06, e - 0.04, 0.1); }
    kiste(m, -e, e, y0 + 0.04, y1, e - 0.06, e, BOHLE, 'bnew'); stab(m, -e - 0.03, y0 + 0.08, e + 0.02, e + 0.03, y0 + 0.08, e + 0.02, 0.12); stab(m, -e - 0.03, y1 - 0.03, e + 0.02, e + 0.03, y1 - 0.03, e + 0.02, 0.12); stab(m, e, y0, e, e, y1, e, 0.15);
    for (const s of [-1, 1]) { stab(m, s * (e - 0.06), y0 + 0.12, e + 0.02, s * (e - 0.42), y1 - 0.08, e + 0.02, 0.08); kiste(m, s * 0.48 - 0.16, s * 0.48 + 0.16, y0 + 0.5, y0 + 0.86, e, e + 0.012, { ...LOCH, lay: LAY.GLOW, ao: m.rnd() }, 'nbtew'); m.push(); m.move(s * 0.48, y0 + 0.9, e + 0.02); m.rotX(-0.75); kiste(m, -0.19, 0.19, -0.4, 0, 0, 0.035, GRAU, 'n'); m.pop(); }
  });
  q4(m, -e, y0 + 0.04, -e, e, y0 + 0.04, -e, e, y0 + 0.04, e, -e, y0 + 0.04, e, { ...BOHLE, ao: 0.45 });
}

// ---------- 2. Zwieselbrüder ----------
// Links haust Hartnid, rechts Hadmar. Gleich hoch, gleich breit, sonst einigt man sich auf nichts: Steinfarbe, Richtung des Firsts, Zaun, sogar der Brunnen ist doppelt da
const ZW = { x: 2.98, z: -2.92, h: 1.24 };
const ZWST = [{ T: 4.3, og: 1.05, dach: 1.75, y: 1.45, bruecke: 3.15, halle: [1.3, 1.6], mauer: 1.25 }, { T: 6.2, og: 1.15, dach: 2.05, y: 2.0, bruecke: 4.7, halle: [2.05, 1.85], mauer: 1.6 }, { T: 8.3, og: 1.25, dach: 2.35, y: 2.5, bruecke: 6.1, halle: [3.05, 2.1], mauer: 1.9 }];
function zwiesel(m, l) {
  const Q = ZWST[l], { x, z, h } = ZW; boden(m, -1.6, 1.6, -4.2, 1.2, 0.02, { c: dim(P.rubble, 0.85), lay: LAY.COBBLE });
  for (const s of [-1, 1]) {
    const c = s < 0 ? warm : kuehl; m.at(s * x, 0, z, 0, m => brudersturm(m, l, s, c)); m.at(s * 2.9, 0, -0.36, 0, m => bruderhalle(m, l, s, c));
    // Treppe an der Halle entlang zum Hocheingang, die beiden Türen liegen einander genau gegenüber
    const a = s < 0 ? -1.52 : 0.84, b = a + 0.68; stufen(m, a, b, 0.95, -1.35, Q.y, { c, zu: s < 0 ? 'w' : 'e' }); kiste(m, min(s * 0.83, s * 1.76), max(s * 0.83, s * 1.76), 0, Q.y, -2.5, -1.36, { c, lay: LAY.ASHLAR, topO: { c: S.deck, lay: LAY.COBBLE } }, s < 0 ? 'bw' : 'be');
    for (const zz of [-2.42, -1.42]) stab(m, s * 0.9, Q.y, zz, s * 0.9, Q.y + 0.52, zz, 0.07); stab(m, s * 0.9, Q.y + 0.5, -2.46, s * 0.9, Q.y + 0.5, -1.38, 0.06); stab(m, s * 0.9, Q.y + 0.5, -1.4, s * 0.9, 0.62, 0.8, 0.06); stab(m, s * 0.9, 0, 0.8, s * 0.9, 0.66, 0.8, 0.07);
  }
  bruecke(m, Q.bruecke, l);
  // Grenze quer durch den Hof
  if (l) { zug(m, 0, 0.95, 0, -4.2, Q.mauer, { t: 0.3, c: P.rubble, krone: l > 1 ? 'dach' : 'platte' }); pfeiler(m, 0, 1.0, 0.42, Q.mauer + 0.25, { c: P.rubble, lay: LAY.RUBBLE }); } else pfaehle(m, 0, 1.0, 0, -4.15, Q.mauer);
  // Vorhof: links Mauer, rechts Pfähle. Vor dem Tor hat jeder seinen eigenen Pfosten
  if (l) { zug(m, -4.25, 4.2, -1.1, 4.2, 0.85, { c: warm }); zug(m, -4.25, 1.05, -4.25, 4.2, 0.85, { c: warm }); } else { for (let i = 0; i < 5; i++) balken(m, -4.2 + i * 0.77, -0.1, 4.2, -4.2 + i * 0.77, 0.75, 4.2, 0.1); for (const y of [0.32, 0.62]) stab(m, -4.25, y, 4.2, -1.05, y, 4.2, 0.07); for (const y of [0.32, 0.62]) stab(m, -4.2, y, 1.1, -4.2, y, 4.2, 0.07); for (const zz of [1.2, 2.2, 3.2]) balken(m, -4.2, -0.1, zz, -4.2, 0.75, zz, 0.1); }
  pfaehle(m, 1.2, 4.2, 4.2, 4.2, 0.85); pfaehle(m, 4.2, 4.0, 4.2, 1.15, 0.85);
  pfeiler(m, -0.98, 4.2, 0.42, 1.75, { c: warm, lay: LAY.RUBBLE }); balken(m, 0.95, -0.1, 4.2, 0.95, 1.95, 4.2, 0.24); m.cone(0.95, 1.95, 4.2, 0.17, 0.26, 4, { c: P.woodPale, lay: LAY.TIMBER }); m.at(-0.98, 0, 3.99, PI, m => fackel(m, 0, 1.2, 0)); m.at(0.95, 0, 4.08, PI, m => fackel(m, 0, 1.2, 0));
  lagerfeuer(m); if (l) for (const s of [-1, 1]) m.at(s * 3.7, 0, 3.72, s * 0.6, m => brunnen(m)); m.barrel(3.95, 0, 1.5); m.barrel(3.9, 0, 1.85, 0.13, 0.32); m.crate(3.93, 0, 2.4, 0.34); if (l) m.logs(-3.91, 0, 1.6, 0.26, 3, { r: 0.075 }); verwittern(m);
}
const brunnen = m => { m.cyl(0, 0, 0, 0.3, 0.29, 0.42, 10, { ...BRUCH, skip: 't' }); m.cyl(0, 0.4, 0, 0.33, 0.33, 0.06, 10, KAPPE); m.cyl(0, 0.46, 0, 0.23, 0.23, 0.004, 10, { c: lin('#20333c'), lay: LAY.PLAIN }); for (const s of [-1, 1]) balken(m, s * 0.29, 0.2, 0, s * 0.29, 1.2, 0, 0.07); balken(m, -0.36, 1.16, 0, 0.36, 1.16, 0, 0.08); stab(m, 0.05, 0.46, 0, 0.05, 1.14, 0, 0.025, { c: P.linen }); };
function brudersturm(m, l, s, c) {
  const { T, og, dach, y } = ZWST[l], h = ZW.h, e = h + 0.25, yk = l ? 0 : 1.75;
  sockel(m, h, h, 0.7, 0.16, { y: 0 }); q4(m, -h, -0.35, h + 0.16, h, -0.35, h + 0.16, h, 0, h + 0.16, -h, 0, h + 0.16, BRUCH);
  if (l) { mauer4(m, h, h, 0.75, T, { c, n: 7, rand: 0.34, hoch: T - 0.7 }); eckquader(m, h, h, 0.8, T - 0.1, { c: dim(c, 0.98), sparsam: true }); for (const g of l > 1 ? [2.35, 5.0] : [2.9]) gurt(m, h, h, g, 0.1, 0.05); }
  else { mauer4(m, h, h, 0.75, yk, { lay: LAY.RUBBLE, c: dim(P.rubble, s < 0 ? 1.04 : 0.94) }); m.box(0, yk, 0, h * 2 - 0.06, T - yk, h * 2 - 0.06, { c: s < 0 ? P.wood : P.oakLight, lay: LAY.PLANKS, rotUV: true, skip: 'bt' }); seiten(m, m => { stab(m, h - 0.03, yk - 0.05, h - 0.03, h - 0.03, T, h - 0.03, 0.18); for (const g of [yk, (yk + T) / 2]) stab(m, -h, g, h, h, g, h, 0.13); }); }
  obergeschoss(m, h, e, T, T + og); m.gable(0, T + og, 0, e * 2, e * 2, dach, { axis: s < 0 ? 'z' : 'x', ...SCHINDEL, ov: 0.2, og: 0.16, sag: 0.04, gable: BOHLE });
  m.at(0, 0, 0, s < 0 ? 0 : PI / 2, m => { for (const q of [0, PI]) m.at(0, 0, 0, q, m => { m.window(0, T + og + dach * 0.22, e + 0.01, 0.3, 0.36, { shut: true }); balken(m, 0, T + og + dach + 0.02, e - 0.2, 0, T + og + dach + 0.02, e + 0.42, 0.11); }); });
  fahne(m, 0, T + og + dach, 0, 0.75, 0.95, 0.52);
  // Fenster: außen und vorn, zur Brücke hin nur der vermauerte Durchgang
  m.at(0, 0, 0, -s * PI / 2, m => { bogentuer(m, s * 0.8, y, h - 0.02, 0.5, 1.0); if (l > 1) spalt(m, -s * 0.62, T - 1.35, h, 0.5); });
  seiten(m, (m, r) => { if (r === (s < 0 ? 1 : 3)) return; const vorn = r === 0; if (l) { if (l > 1) biforium(m, 0, T - 1.9, h, 0.6, 0.9, { laden: !vorn }); else bogenfenster(m, 0, T - 1.6, h, 0.34, 0.82, { laden: true }); if (l > 1) for (const q of [-0.55, 0.55]) bogenfenster(m, q, 5.45 - 1.35, h, 0.24, 0.62); if (!vorn) for (const q of [-0.5, 0.5]) spalt(m, q, 1.35, h, 0.52); } else { m.window(0, T - 1.15, h - 0.02, 0.3, 0.42, { shut: true }); if (!vorn) m.slit(0, 0.95, h, 0.45); } });
  // Heimlicher Erker nach außen, bei beiden genau gegenüber
  if (l) m.at(0, 0, 0, s * PI / 2, m => m.at(s * 0.62, 0, h, 0, m => { const b = T - 3.0; kiste(m, -0.26, 0.26, b, b + 0.85, 0, 0.36, GRAU, 'n'); for (const q of [-1, 1]) stab(m, q * 0.2, b - 0.35, 0, q * 0.2, b + 0.02, 0.3, 0.07); m.lean(0, b + 0.85, 0.18, 0.52, 0.36, 0.22, { ...SCHINDEL, ov: 0.06, sides: GRAU }); }));
}
function bruderhalle(m, l, s, c) {
  const [hw, rh] = ZWST[l].halle, hx = 1.34, hz = 1.36, st = l ? null : 1;
  if (st) { kiste(m, -hx - 0.05, hx + 0.05, -0.35, 0.28, -hz, hz + 0.05, BRUCH); m.box(0, 0.28, 0, hx * 2, hw - 0.28, hz * 2, { c: P.wood, lay: LAY.PLANKS, skip: 'bt' }); seiten(m, (m, r) => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz; if (r === 2) return; for (let i = 0; i <= 3; i++) stab(m, -w + 2 * w * i / 3, 0.24, d + 0.01, -w + 2 * w * i / 3, hw, d + 0.01, 0.12); stab(m, -w - 0.06, hw - 0.04, d, w + 0.06, hw - 0.04, d, 0.13); }); }
  else { sockel(m, hx, hz, 0.45, 0.1, { ohne: [2] }); seiten(m, (m, r) => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz; if (r !== 2) wand(m, -w, w, 0.5, hw, d, { c, n: 5, rand: 0.34 }); }); eckquader(m, hx, hz, 0.55, hw - 0.1, { c: dim(c, 0.98), sparsam: true, ecken: [[1, 1], [-1, 1]] }); if (l > 1) for (const q of [-1, 1]) kiste(m, q > 0 ? hx : -hx - 0.05, q > 0 ? hx + 0.05 : -hx, 1.62, 1.72, -hz, hz + 0.05, KAPPE, ''); if (l > 1) kiste(m, -hx, hx, 1.62, 1.72, hz, hz + 0.05, KAPPE, 'n'); }
  const D = l ? SCHINDEL : STROH, G = l ? { c, lay: LAY.ASHLAR } : { c: P.tool, lay: LAY.PLANKS }; m.gable(0, hw, 0, hx * 2, hz * 2, rh, { axis: s < 0 ? 'z' : 'x', ...D, ov: 0.18, og: s < 0 ? 0.12 : 0.1, th: l ? 0.09 : 0.16, sag: 0.05, gable: G });
  m.at(0, 0, hz, 0, m => { // Vorderseite mit der eigenen Haustür
    if (l) { bogentuer(m, s * 0.62, 0.12, 0.01, 0.5, 0.98); kiste(m, s * 0.62 - 0.42, s * 0.62 + 0.42, -0.2, 0.11, 0, 0.16, KAPPE, 'bn'); bogenfenster(m, -s * 0.5, 0.75, 0, 0.26, 0.56, { laden: true }); if (l > 1) for (const q of [-0.6, 0.6]) bogenfenster(m, q, 1.98, 0, 0.3, 0.76, { laden: true }); if (s < 0) biforium(m, 0, hw + 0.35, 0, 0.5, 0.7, {}); }
    else { m.door(s * 0.55, 0.05, 0.02, 0.5, 0.98); m.window(-s * 0.55, 0.62, 0.02, 0.28, 0.34, { shut: true }); }
  });
  m.at(0, 0, 0, s * PI / 2, m => { for (const q of [-0.6, 0.55]) if (l) { bogenfenster(m, q, l > 1 ? 1.98 : 0.95, hx, 0.28, 0.66, { laden: true }); if (l > 1) spalt(m, q, 0.72, hx, 0.42); } else m.window(q, 0.6, hx + 0.01, 0.28, 0.34, { shut: true }); });
  schlot(m, s * 0.62, hw + rh * 0.35, -0.75, rh * 0.65 + 0.45);
}
// Brücke zwischen den Türmen, in der Mitte vermauert
function bruecke(m, y, l) {
  const X = ZW.x - ZW.h + 0.02, z = ZW.z, w = 0.56;
  m.at(0, 0, z, 0, m => {
    if (!l) { // Holzsteg, mit Pfählen vernagelt
      for (const s of [-1, 1]) { balken(m, -X, y - 0.1, s * 0.42, X, y - 0.1, s * 0.42, 0.17); for (const q of [-1.6, -0.85, 0.85, 1.6]) stab(m, q, y, s * 0.5, q, y + 0.62, s * 0.5, 0.075); stab(m, -X, y + 0.6, s * 0.5, X, y + 0.6, s * 0.5, 0.07); stab(m, s * (X - 0.02), y - 0.95, 0, s * (X - 0.85), y - 0.14, 0, 0.13); } bohlen(m, -X, X, y + 0.02, -w, w, 0.06, 0.26);
      for (let i = 0; i < 6; i++) stamm(m, 0, -0.5 + i * 0.2, y - 0.3, y + 1.35 + 0.25 * m.rnd(), 0.1, { seg: 5, sp: 0.24 }); for (const q of [0.35, 0.95]) { stab(m, -0.12, y + q, -0.62, -0.12, y + q + 0.12, 0.62, 0.09); stab(m, 0.12, y + q + 0.12, -0.62, 0.12, y + q, 0.62, 0.09); } return;
    }
    const n = 10, r = 0.95, yk = y - 0.28 - r, B = bogenpunkte(0, yk, X, n, r / X), st = { c: mix(warm, kuehl, 0.5), lay: LAY.ASHLAR }; for (const q of [0, PI]) m.at(0, 0, 0, q, m => { for (let i = 0; i < n; i++) { vieleck(m, [B[i + 1], B[i], [B[i][0], y], [B[i + 1][0], y]], w, st); const a = B[i], b = B[i + 1], k = 0.17, f = p => { const L = hypot(p[0], (p[1] - yk) * X / r) || 1; return [p[0] + p[0] / L * k * 0.4, p[1] + k]; }, c = f(a), d = f(b); q4(m, a[0], a[1], w + 0.05, c[0], c[1], w + 0.05, d[0], d[1], w + 0.05, b[0], b[1], w + 0.05, { ...KAPPE, c: dim(i & 1 ? S.cap : S.warm, 0.95 + 0.1 * m.rnd()) }); q4(m, b[0], b[1], w + 0.05, b[0], b[1], w, a[0], a[1], w, a[0], a[1], w + 0.05, KAPPE); q4(m, c[0], c[1], w + 0.05, c[0], c[1], w, d[0], d[1], w, d[0], d[1], w + 0.05, KAPPE); } });
    for (let i = 0; i < n; i++) { const a = B[i], b = B[i + 1]; q4(m, a[0], a[1], -w, a[0], a[1], w, b[0], b[1], w, b[0], b[1], -w, { ...st, ao: 0.55 }); }
    kiste(m, -X, X, y, y + 0.05, -w, w, { c: S.deck, lay: LAY.COBBLE }); for (const s of [-1, 1]) { kiste(m, -X, X, y - 0.06, y + 0.5, s > 0 ? w - 0.14 : -w - 0.04, s > 0 ? w + 0.04 : -w + 0.14, st, 'ew'); kiste(m, -X, X, y + 0.5, y + 0.57, s > 0 ? w - 0.18 : -w - 0.08, s > 0 ? w + 0.08 : -w + 0.18, KAPPE, 'bew'); }
    // die Sperre: grob vermauert, höher als ein Mann, obenauf Spieße
    const H = l > 1 ? 2.15 : 1.8; kiste(m, -0.26, 0.26, y - 0.04, y + H, -w - 0.12, w + 0.12, { c: mix(P.brickPale, P.rubble, 0.35), lay: LAY.RUBBLE }); m.gable(0, y + H, 0, 0.52, w * 2 + 0.24, 0.24, { axis: 'z', ...SCHINDEL, ov: 0.08, og: 0.05, th: 0.05, ridge: false, gable: BRUCH }); for (const q of [-0.5, -0.17, 0.17, 0.5]) { stab(m, 0, y + H + 0.18, q, 0, y + H + 0.5, q, 0.05, EISEN); m.cone(0, y + H + 0.5, q, 0.05, 0.22, 4, EISEN); }
  });
}

// ---------- 3. Gerwig ----------
// Seit zwanzig Jahren im Bau. Gezeichnet mit dem Turm links, gebaut im Spiegel: Der Bergfried steht rechts hinten, der Palas links, sonst gleicht der Umriss dem von Richenza und Irmhild.
// Die Krone steigt zur Mitte hin an, dort steht der Kran. Sein Ausleger greift über den Palas und ist aus der üblichen Kamera in allen vier Drehungen des Hofplans zu sehen
const KRAN = -0.1, SCHWENK = -0.06, SEIL = { c: P.linen, lay: LAY.PLAIN }, GW = { x: -1.93, z: -1.94 }, GWST = [{ h: 2.08, a: 2.3, b: 4.2, bock: 0.75, palas: [1.35, 1.75] }, { h: 2.18, a: 4.0, b: 6.3, bock: 0.95, palas: [2.2, 1.95] }, { h: 2.28, a: 6.0, b: 8.7, bock: 1.1, palas: [3.2, 2.2] }]; // breit und niedrig: ein mächtiger Stumpf, der nicht höher werden will
function gerwig(m, l) {
  const Q = GWST[l]; boden(m, -4.3, 4.3, 0.1, 4.15, 0.018, { ...ERDE, c: dim(mix(P.dirt, P.rubble, 0.42), 1.02) });
  m.push(); m.scale(-1, 1, 1); m.at(GW.x, 0, GW.z, 0, m => rohbau(m, l)); m.at(GW.x + 0.42, Q.b + 0.02 + Q.bock, GW.z - Q.h + 0.88, KRAN, m => tretkran(m, l)); m.at(2.77, 0, -1.66, 0, m => halberPalas(m, l)); m.pop(); bauhof(m, l); lagerfeuer(m); verwittern(m);
}
function rohbau(m, l) {
  const { h, a, b } = GWST[l], t = 0.62, lage = 0.36, n = 5, hoch = (x, z) => { const f = 0.42 * (x + h) / (2 * h) + 0.58 * (h - z) / (2 * h); return a + max(0, min(1, f * 1.15 - 0.08)) * (b - a); }, c = S.stone;
  sockel(m, h, h, l ? 1.0 : 0.7, 0.2); q4(m, -h - 0.2, -0.35, h + 0.2, h + 0.2, -0.35, h + 0.2, h + 0.2, 0, h + 0.2, -h - 0.2, 0, h + 0.2, BRUCH); const y0 = l ? 1.05 : 0.75; mauer4(m, h, h, y0, a, { c, n: l ? 11 : 4, rand: 0.4 }); eckquader(m, h, h, y0 + 0.05, a, { sparsam: true }); for (const y of l > 1 ? [3.1, 5.45] : l ? [3.1] : []) gurt(m, h, h, y, 0.13, 0.06);
  seiten(m, (m, r) => { // Krone in Lagen, jede Seite in fünf Stücken
    const L = r & 1 ? h - t : h, w = 2 * L / n, wx = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]][r]; for (let i = 0; i < n; i++) {
      const u = -L + w * (i + 0.5), X = u * wx[0] + (h - t / 2) * wx[1], Z = u * wx[2] + (h - t / 2) * wx[3], H = a + max(0, round((hoch(X, Z) - a) / lage + (m.rnd() - 0.5) * 0.7)) * lage; if (H > a + 0.01) kiste(m, u - w / 2, u + w / 2, a, H, h - t, h, { c, lay: LAY.ASHLAR, topO: KERN }); else q4(m, u - w / 2, a, h, u + w / 2, a, h, u + w / 2, a, h - t, u - w / 2, a, h - t, KERN);
      for (let k = 0; k < 2; k++) if (m.rnd() > 0.45) { const b = 0.3 + 0.16 * m.rnd(), q = u + (m.rnd() - 0.5) * (w - b); kiste(m, q - b / 2, q + b / 2, H, H + 0.17, h - 0.26 - 0.3 * k, h - 0.02 - 0.3 * k, { c: dim(S.cap, 0.95 + 0.2 * m.rnd()), lay: LAY.PLAIN }); } // frisch versetzte Quader
    }
    q4(m, -h + t, a - 0.6, h - t, -h + t, a + 0.001, h - t, h - t, a + 0.001, h - t, h - t, a - 0.6, h - t, { ...KERN, ao: 0.6 }); // Innenseite
    for (let y = y0 + 0.75, k = 0; y < a - 0.3; y += 1.15, k++) for (const q of [-0.7, 0.7]) kiste(m, q * h - 0.055, q * h + 0.055, y, y + 0.11, h, h + 0.004, LOCH, 'nbtew'); // Rüstlöcher
    if (l) { if (r !== 1) { if (l > 1) biforium(m, 0, 4.0, h, 0.7, 1.0, { laden: r === 2 }); spalt(m, 0, 1.7, h, 0.62); } else spalt(m, 0, 2.5, h, 0.62); }
  });
  bohlen(m, -h + t, h - t, a - 0.55, -h + t, h - t, 0.06, 0.3); balken(m, -h + 0.4, a - 0.3, -0.3, h - 0.4, a - 0.3, -0.3, 0.16); leiter(m, -0.6, a - 0.55, 0.9, -0.6, a + 1.5, -0.6, 0.4);
  // Eingang: hoch gelegen, bis auf Weiteres über eine Leiter
  const yt = l ? 2.0 : 0.95; bogentuer(m, 0.95, yt, h + BO, 0.52, 1.0); kiste(m, 0.45, 1.45, yt - 0.12, yt, h, h + 0.62, GRAU, ''); for (const q of [0.55, 1.35]) balken(m, q, yt - 0.7, h, q, yt - 0.14, h + 0.5, 0.09); leiter(m, 1.32, -0.05, h + 1.05, 1.32, yt + 0.1, h + 0.6, 0.36);
  geruest(m, h, a, b, l, 0, l > 1 ? 4.4 : 0); m.at(0, 0, 0, -PI / 2, m => geruest(m, h, a, b, l, 1, l ? a - 2.5 : 0));
}
// Stangengerüst vor einer Seite. links: linke Seite des Turms (schmaler Raum). y0 > 0: ausgekragt über Streben, sonst vom Boden
function geruest(m, h, a, b, l, links, y0) {
  const d = h + (links ? 0.36 : 0.5), X = h - 0.12, n = 3, T = (links ? a + 0.5 * (b - a) : a + 0.34 * (b - a)) + 0.55, P0 = i => -X + 2 * X * i / n; for (let i = 0; i <= n; i++) { balken(m, P0(i), y0 ? y0 - 0.35 : -0.1, d, P0(i) + 0.03, T + 0.35 + 0.65 * m.rnd(), d, 0.1, HELL); if (y0) stab(m, P0(i), y0 - 0.95, h, P0(i), y0 - 0.08, d + 0.04, 0.1, HELL); }
  for (let y = y0 || 1.15, k = 0; y < T; y += 1.35, k++) { balken(m, -X - 0.22, y, d + 0.06, X + 0.22, y, d + 0.06, 0.08, HELL); for (let i = 0; i <= n; i++) balken(m, P0(i), y - 0.05, h - 0.08, P0(i), y - 0.05, d + 0.16, 0.08, HELL); const u = X * (0.35 + 0.6 * m.rnd()); kiste(m, k & 1 ? -X : -u, k & 1 ? u : X, y + 0.0, y + 0.045, h + 0.02, d + 0.02, GRAU, ''); if (y + 1.35 < T) { const s = k & 1 ? 1 : -1; leiter(m, s * X * 0.45, y + 0.04, d - 0.1, s * X * 0.72, y + 1.5, d - 0.16, 0.26); } }
  for (let i = 0; i < n; i += 2) stab(m, P0(i), y0 || 0.1, d + 0.07, P0(i + 1), min(T, (y0 || 0.1) + 2.5), d + 0.07, 0.07, HELL);
}
// Tretradkran, Ausleger nach +x, Grundrahmen auf y = 0
function tretkran(m, l) {
  const Z = 0.6, R = 0.95, cx = -0.72, cy = 1.08, n = 14, H = { c: P.oakLight, lay: LAY.TIMBER }, w = 0.34;
  for (const s of [-1, 1]) { balken(m, -2.05, 0.06, s * Z, 1.6, 0.06, s * Z, 0.18, H); for (const x of [-1.42, -0.02]) stab(m, x, 0.1, s * Z, cx, cy + 0.12, s * Z, 0.13, H); stab(m, 0.0, 0.12, s * Z, 0.92, 1.35, s * 0.1, 0.12, H); } for (const x of [-1.9, -0.72, 0.92, 1.45]) balken(m, x, -0.06, -Z - 0.35, x, -0.06, Z + 0.35, 0.16, H); bohlen(m, -2.0, 1.55, 0.17, -Z - 0.05, Z + 0.05, 0.05, 0.3);
  // Bock: hebt den Kran über die Krone, damit der Ausleger rundum frei schwenkt. Vorn links steht er auf dem Turmboden
  const { a, b, bock: B } = GWST[l], fuss = [[-1.9, -1, B + 0.4 * (b - a) + 0.35], [1.45, -1, B + 0.35], [-1.9, 1, B + b - a + 0.5], [1.45, 1, B + 0.9]]; for (const [x, s, t] of fuss) balken(m, x, -t, s * (Z + 0.12), x, -0.1, s * (Z + 0.06), 0.17, H);
  for (const s of [-1, 1]) { stab(m, -1.9, -B, s * (Z + 0.14), -0.7, -0.12, s * (Z + 0.1), 0.1, H); stab(m, 1.45, -B, s * (Z + 0.14), 0.3, -0.12, s * (Z + 0.1), 0.1, H); } for (const x of [-1.9, 1.45]) stab(m, x + 0.1, -B * 0.95, -Z, x + 0.1, -0.12, Z, 0.09, H);
  const p = i => [cx + cos(i * 2 * PI / n) * R, cy + sin(i * 2 * PI / n) * R]; for (let i = 0; i < n; i++) { const [ax, ay] = p(i), [bx, by] = p(i + 1); for (const s of [-1, 1]) stab(m, ax, ay, s * w, bx, by, s * w, 0.13, H); m.beam((ax + bx) / 2, (ay + by) / 2, -w, (ax + bx) / 2, (ay + by) / 2, w, 0.05, { ...GRAU, open: true }); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const [ax, ay] = p(i * n / 6 + 0.6), [bx, by] = p(i * n / 6 + 0.6 + n / 2); stab(m, ax, ay, s * w, bx, by, s * w, 0.075, H); } balken(m, cx, cy, -Z - 0.12, cx, cy, Z + 0.12, 0.17, H);
  // Kaiserstiel, Ausleger, Strebe, Seil
  const K = 2.75, kx = 0.92, tx = 3.3, ty = 3.45, S = KRAN + SCHWENK, C = cos(SCHWENK), D = -sin(SCHWENK); balken(m, kx, 0.1, 0, kx, K, 0, 0.21, H); stab(m, kx, K - 0.08, 0, -1.85, 0.15, 0, 0.05, SEIL); fahne(m, kx, K, 0, l > 1 ? 0.9 : 0.75, l > 1 ? 1.15 : 0.95, l > 1 ? 0.62 : 0.52); stab(m, cx + 0.1, cy + 0.08, 0, kx, K - 0.35, 0, 0.04, SEIL);
  m.at(kx, 0, 0, SCHWENK, m => { for (const s of [-1, 1]) balken(m, -0.12, 1.3, s * 0.12, tx, ty, s * 0.07, 0.14, H); stab(m, 0, K - 0.08, 0, tx - 0.5, ty - 0.25, 0, 0.08, H); for (const f of [0.35, 0.68]) stab(m, tx * f, 1.3 + (ty - 1.3) * f, -0.16, tx * f, 1.3 + (ty - 1.3) * f, 0.16, 0.08, H); m.at(tx - 0.03, ty - 0.02, 0, 0, m => { m.push(); m.rotX(PI / 2); m.cyl(0, -0.05, 0, 0.13, 0.13, 0.1, 9, { c: P.wood, lay: LAY.TIMBER, bottom: true }); m.pop(); }); stab(m, 0, K - 0.35, 0, tx, ty + 0.1, 0, 0.04, SEIL); });
  m.anchor('last', kx + (tx + 0.1) * C, ty, (tx + 0.1) * D, { ry: -S });
}
// Quader am Seil, Aufhängung im Ursprung. Pendelt leicht im Wind
function last(k, l) {
  const y = l ? -4.9 : -3.5; stab(k, 0, 0, 0, 0, y + 0.55, 0, 0.05, SEIL); for (const s of [-1, 1]) stab(k, 0, y + 0.6, 0, s * 0.27, y + 0.02, 0, 0.035, SEIL); kiste(k, -0.32, 0.32, y - 0.4, y, -0.24, 0.24, { c: dim(S.cap, 1.1), lay: LAY.PLAIN }, '');
}
gerwig.teile = [{ name: 'last', when: 'wind', axis: 'x', swing: 0.045, speed: 0.9, make: last }];
// Palas mit halbem Dach: hinten gedeckt, vorn nackte Sparren
function halberPalas(m, l) {
  const [hw, rh] = GWST[l].palas, hx = 1.6, hz = 2.6, zc = -0.35, st = { c: warm, lay: l ? LAY.ASHLAR : LAY.PLANKS }; // zc: hier hört das Dach auf
  if (l) { sockel(m, hx, hz, 0.55, 0.12); mauer4(m, hx, hz, 0.6, hw, { c: warm, n: 8, rand: 0.36 }); eckquader(m, hx, hz, 0.65, hw - 0.1, { sparsam: true }); if (l > 1) gurt(m, hx, hz, 1.85, 0.1, 0.05); }
  else { kiste(m, -hx - 0.06, hx + 0.06, -0.35, 0.3, -hz - 0.06, hz + 0.06, BRUCH); m.box(0, 0.3, 0, hx * 2, hw - 0.3, hz * 2, { c: P.wood, lay: LAY.PLANKS, skip: 'bt' }); seiten(m, (m, r) => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz, n = r & 1 ? 5 : 3; for (let i = 0; i <= n; i++) stab(m, -w + 2 * w * i / n, 0.25, d + 0.01, -w + 2 * w * i / n, hw, d + 0.01, 0.13); }); }
  for (const s of [-1, 1]) balken(m, s * (hx - 0.05), hw + 0.03, -hz, s * (hx - 0.05), hw + 0.03, hz + 0.05, 0.15); bohlen(m, -hx + 0.02, hx - 0.02, hw - 0.02, zc - 0.1, hz - 0.01, 0.05, 0.3, { ruhig: 1 });
  const L = zc + hz; m.gable(0, hw, -hz + L / 2, hx * 2, L, rh, { axis: 'z', ...(l ? SCHINDEL : STROH), ov: 0.2, og: 0.08, th: l ? 0.09 : 0.16, sag: 0.03, gable: l ? { c: warm, lay: LAY.ASHLAR } : BOHLE }); m.at(0, 0, zc + 0.09, 0, m => { for (const x of [-0.75, 0, 0.75]) stab(m, x, hw + 0.05, 0, x, hw + rh * (1 - abs(x) / hx) - 0.1, 0, 0.09); });
  for (let i = 0; i < 6; i++) { const z = zc + 0.52 + (hz - zc - 0.68) * i / 5; for (const s of [-1, 1]) balken(m, s * (hx + 0.2), hw - 0.3 * rh / hx + 0.12, z + s * 0.05, -s * 0.2, hw + rh * 1.13, z + s * 0.05, 0.115, HELL); stab(m, -hx * 0.42, hw + rh * 0.58, z, hx * 0.42, hw + rh * 0.58, z, 0.09, HELL); if (i % 2) for (const s of [-1, 1]) stab(m, s * hx * 0.5, hw, z, s * hx * 0.36, hw + rh * 0.6, z, 0.08, HELL); }
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const f = 0.02 + k * 0.105, x = s * (hx + 0.12) * (1 - f), y = hw + rh * f - 0.02; stab(m, x, y + 0.07, zc, x, y + 0.07, hz - (s > 0 ? 0.2 + 0.55 * k : 0.05 + 0.3 * k), 0.055, HELL); } // erste Latten
  if (l) for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const x0 = s > 0 ? 0.36 + 0.42 * i : -hx, x1 = s > 0 ? hx : -0.7 - 0.3 * i; if (x1 > x0) kiste(m, x0, x1, hw + i * 0.36, hw + (i + 1) * 0.36, hz - 0.3, hz, { ...st, topO: KERN }, 'b'); } // angefangener Giebel
  m.at(0, 0, hz, 0, m => { if (l) { bogentuer(m, -0.7, 0.14, 0.02, 0.56, 1.08); kiste(m, -1.15, -0.25, -0.2, 0.13, 0, 0.18, KAPPE, 'bn'); bogenfenster(m, 0.55, 0.85, 0, 0.3, 0.62); if (l > 1) for (const x of [-0.75, 0.55]) bogenfenster(m, x, 2.2, 0, 0.4, 1.0); } else { m.door(-0.6, 0.05, 0.02, 0.54, 1.02); m.window(0.6, 0.7, 0.02, 0.32, 0.36); } });
  for (const s of [-1, 1]) m.at(0, 0, 0, s * PI / 2, m => { for (const x of [-1.8, -0.6, 0.6, 1.8]) if (l > 1) bogenfenster(m, x, 2.2, hx, 0.36, 0.95, { laden: s * x < 0 }); else if (l) bogenfenster(m, x, 1.15, hx, 0.32, 0.8, { laden: s * x < 0 }); else if (abs(x) > 1) m.window(x, 0.7, hx + 0.02, 0.3, 0.36, { shut: true }); });
  schlot(m, -0.75, hw + rh * 0.35, -1.7, rh * 0.65 + 0.5);
}
// Bauhof: Quaderstapel, Bauholz, Kalkgrube, angefangene Hofmauer, Torbogen auf dem Lehrgerüst
function bauhof(m, l) {
  const quader = (x, y, z, w, h, d) => kiste(m, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, { c: dim(S.cap, 0.98 + 0.24 * m.rnd()), lay: LAY.PLAIN }); for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) for (const q of [0, 1]) quader(3.72 + q * 0.42, j * 0.24, 1.5 + (i + j / 2) * 0.46, 0.38, 0.23, 0.42); for (const [x, z, r] of [[3.75, 3.62, 0.4], [4.1, 3.3, 0.2]]) m.at(x, 0, z, r, m => kiste(m, -0.2, 0.2, 0, 0.24, -0.16, 0.16, { c: dim(S.cap, 1.1), lay: LAY.PLAIN }));
  m.at(-4.06, 0, 2.3, PI / 2, m => { for (let i = 0; i < 5; i++) balken(m, -1.15, 0.1 + 0.19 * (i / 3 | 0), -0.2 + 0.2 * (i % 3) + 0.1 * (i / 3 | 0), 1.15, 0.1 + 0.19 * (i / 3 | 0), -0.2 + 0.2 * (i % 3) + 0.1 * (i / 3 | 0), 0.17, HELL); });
  // Hofmauer: links stehen drei Lagen, zum Tor hin nur der Grund. Rechts ein Flechtzaun auf Abruf
  const h = [0.55, 0.9, 1.25][l], st = { c: S.stone, krone: 'roh', t: 0.4, lay: LAY.ASHLAR }; zug(m, -4.22, 0.95, -4.22, 4.2, h, st); zug(m, -4.4, 4.2, -3.1, 4.2, h, st); zug(m, -3.1, 4.2, -2.2, 4.2, h * 0.62, st); zug(m, -2.2, 4.2, -1.2, 4.2, h * 0.28, st);
  for (let i = 0; i < 8; i++) balken(m, 1.35 + i * 0.41, -0.1, 4.22, 1.35 + i * 0.41, 0.72 + 0.12 * m.rnd(), 4.22, 0.075); kiste(m, 1.3, 4.25, 0.04, 0.58, 4.19, 4.25, { c: P.woodPale, lay: LAY.WICKER }, ''); kiste(m, 4.19, 4.25, 0.04, 0.58, 1.2, 4.2, { c: P.woodPale, lay: LAY.WICKER }, '');
  pfeiler(m, -0.98, 4.2, 0.44, l ? 1.7 : 1.1, { lay: LAY.ASHLAR }); kiste(m, 0.76, 1.2, -0.35, l ? 1.1 : 0.7, 3.98, 4.42, { c: S.stone, lay: LAY.ASHLAR, topO: KERN }); m.at(-0.98, 0, 3.98, PI, m => fackel(m, 0, 1.0, 0));
  if (l) { for (const s of [-1, 1]) balken(m, s * 0.8, -0.05, 4.2, s * 0.8, 1.86, 4.2, 0.1, HELL); const B = bogenpunkte(0, 1.86, 0.8, 8), C = bogenpunkte(0, 1.86, 1.12, 8); for (let i = 0; i < 8; i++) { stab(m, B[i][0], B[i][1], 4.2, B[i + 1][0], B[i + 1][1], 4.2, 0.09, HELL); if (i === 5) q4(m, B[i][0], B[i][1], 4.4, B[i][0], B[i][1], 4.0, C[i][0], C[i][1], 4.0, C[i][0], C[i][1], 4.4, KERN); if (i > 4) for (const z of [4.4]) { vieleck(m, [B[i + 1], B[i], C[i], C[i + 1]], z, { c: dim(S.cap, 0.95 + 0.2 * m.rnd()), lay: LAY.PLAIN }); m.at(0, 0, 0, PI, m => vieleck(m, [[-B[i][0], B[i][1]], [-B[i + 1][0], B[i + 1][1]], [-C[i + 1][0], C[i + 1][1]], [-C[i][0], C[i][1]]], -4.0, { c: S.cap, lay: LAY.PLAIN })); q4(m, C[i][0], C[i][1], 4.4, C[i][0], C[i][1], 4.0, C[i + 1][0], C[i + 1][1], 4.0, C[i + 1][0], C[i + 1][1], 4.4, KAPPE); q4(m, B[i + 1][0], B[i + 1][1], 4.4, B[i + 1][0], B[i + 1][1], 4.0, B[i][0], B[i][1], 4.0, B[i][0], B[i][1], 4.4, KAPPE); } } }
  
}

// ---------- 4. Volkmar ----------
// Alles im rechten Winkel, alles doppelt geprüft: Der Donjon steht in der Achse von Tor, Aufgang und Tür, jede Seite hat drei gleiche Felder
const VK = [{ h: 2.0, T: 4.9, y: 1.25, reihen: [3.0], ring: 0.62, eck: [0.62, 1.15] }, { h: 2.3, T: 6.7, y: 1.7, reihen: [2.5, 4.55], ring: 0.9, eck: [0.9, 1.5] }, { h: 2.5, T: 9.1, y: 1.8, reihen: [2.6, 4.75, 6.9], ring: 1.15, eck: [0.92, 1.8] }];
function volkmar(m, l) {
  const { h, T, y, reihen, ring, eck: [eb, eh] } = VK[l], cz = -1.72, e = 0.15, vorn = cz + h + e, STEIN = S.stone, FELD = l ? { c: dim(mix(P.plaster, S.stone, 0.22), 0.96), lay: LAY.PLASTER } : { c: dim(P.rubble, 1.05), lay: LAY.RUBBLE }; boden(m, -4.2, 4.2, -4.2, 4.2, 0.02, { c: dim(S.deck, 0.98), lay: LAY.COBBLE });
  const eck = 0.6, mitte = 0.34, feld = (2 * h - 2 * eck + 2 * e - 2 * mitte) / 3; // je Seite: Ecklisene, Feld, Lisene, Feld, Lisene, Feld, Ecklisene
  m.at(0, 0, cz, 0, m => {
    sockel(m, h + e, h + e, 0.55, 0.12, { lay: l ? LAY.ASHLAR : LAY.RUBBLE }); q4(m, -h - 0.22, -0.35, h + 0.22, h + 0.22, -0.35, h + 0.22, h + 0.22, 0, h + 0.22, -h - 0.22, 0, h + 0.22, BRUCH); mauer4(m, h, h, 0.55, T, FELD);
    const achse = [-feld - mitte, 0, feld + mitte], ys = T - 0.62;
    seiten(m, (m, r) => {
      const L = { c: STEIN, lay: LAY.ASHLAR }, zz = h + e; for (const s of [-1, 1]) { lisene(m, s > 0 ? h + e - eck : -h - e, s > 0 ? h + e : -h - e + eck, 0.55, T, h, zz, L, s > 0 ? 'e' : 'w'); const x = s * (feld + mitte) / 2; lisene(m, x - mitte / 2, x + mitte / 2, 0.55, T, h, zz, L, ''); }
      for (const x of achse) { rundbogenfries(m, x, feld, ys, T, h, zz, L); reihen.forEach((q, i) => { if (!r && !x && q < y + 1.3) return; if (l && i === reihen.length - 1) biforium(m, x, q, h, min(0.62, feld * 0.62), 0.92, {}); else bogenfenster(m, x, q, h, 0.3, 0.78, {}); }); if (r || x) spalt(m, x, 1.15, h, 0.5); }
      for (const q of reihen) if (l) kiste(m, -h - e - 0.04, h + e + 0.04, q - 0.34, q - 0.24, h, zz + 0.04, KAPPE, 'n'); kiste(m, -h - e - 0.05, h + e + 0.05, T - 0.02, T + 0.1, h, zz + 0.05, KAPPE, 'n');
    });
    if (l) { const H = h + e; q4(m, -H, T + 0.1, H, H, T + 0.1, H, H, T + 0.1, -H, -H, T + 0.1, -H, { c: S.deck, lay: LAY.COBBLE }); zinnenkranz(m, H, H, 5, 5, T + 0.1, { c: dim(STEIN, 1.02) }); kiste(m, -h + 0.5, h - 0.5, T + 0.1, T + 0.5, -h + 0.5, h - 0.5, { c: STEIN, lay: LAY.ASHLAR }, 'bt'); zelt(m, 0, T + 0.5, 0, h - 0.4, h * 0.52, BLEI, { k: 0.66, f: 0.32, knauf: 0 }); fahne(m, 0, T + 0.45 + h * 0.52, 0, l > 1 ? 1.5 : 1.2, l > 1 ? 1.35 : 1.15, l > 1 ? 0.74 : 0.62); }
    else { const H = h + e; boden(m, -H, H, -H, H, T + 0.1, { ...SCHINDEL, noAO: false }); seiten(m, (m, r) => { const k = r & 1 ? 0.29 : 0; kiste(m, -H + k, H - k, T + 0.1, T + 0.6, H - 0.24, H, { c: STEIN, lay: LAY.ASHLAR }, 'bt'); kiste(m, -H - 0.05 + k * 1.18, H + 0.05 - k * 1.18, T + 0.6, T + 0.68, H - 0.29, H + 0.05, KAPPE, 'b'); }); zelt(m, 0, T + 0.22, 0, H - 0.26, 1.2, SCHINDEL, { k: 0.66, f: 0.32, knauf: 0 }); fahne(m, 0, T + 1.35, 0, 1.0, 0.95, 0.52); }
  });
  // Aufgang in der Achse: gerade Treppe zwischen zwei Wangen, Absatz, Tür
  const w = 0.56, z1 = vorn + 0.42; kiste(m, -w - 0.12, w + 0.12, 0, y, vorn, z1, { c: STEIN, lay: LAY.ASHLAR, topO: { c: S.deck, lay: LAY.COBBLE } }, 'bn'); stufen(m, -w, w, 3.02, z1, y, { c: STEIN, zu: 'ew' });
  for (const s of [-1, 1]) { const a = s * w, b = s * (w + 0.12), x0 = min(a, b), x1 = max(a, b), L = { c: dim(STEIN, 1.03), lay: LAY.ASHLAR }; q4(m, x1, 0, 3.04, x1, 0, z1, x1, y + 0.32, z1, x1, 0.32, 3.04, L); q4(m, x0, 0, z1, x0, 0, 3.04, x0, 0.32, 3.04, x0, y + 0.32, z1, L); q4(m, x0, 0, 3.04, x1, 0, 3.04, x1, 0.32, 3.04, x0, 0.32, 3.04, L); q4(m, x0 - 0.03, 0.34, 3.07, x1 + 0.03, 0.34, 3.07, x1 + 0.03, y + 0.34, z1, x0 - 0.03, y + 0.34, z1, KAPPE); kiste(m, x0, x1, y - 0.02, y + 0.32, vorn, z1, L, 'b'); kiste(m, x0 - 0.03, x1 + 0.03, y + 0.32, y + 0.38, vorn, z1, KAPPE, 'b'); }
  bogentuer(m, 0, y, vorn - e, 0.6, 1.12); wappen(m, 0, y + 1.6, vorn - e, 0.5); for (const s of [-1, 1]) fackel(m, s * (feld + mitte) / 2, y + 0.75, vorn);
  // Hofmauer: überall gleich hoch, Pfeiler im gleichen Abstand
  const R = 4.2, H = ring, zb = cz - h - e + 0.16, Z = { c: STEIN, t: 0.3, lay: l ? LAY.ASHLAR : LAY.RUBBLE }, L = R - zb; for (const s of [-1, 1]) {
    zug(m, s > 0 ? 1 : -R, R, s > 0 ? R : -1, R, H, Z); zug(m, s * R, R, s * R, zb, H, Z); zug(m, s * R, zb, s * (h + e), zb, H, Z); pfeiler(m, s * 2.5, R, 0.42, H + 0.34, { c: STEIN }); for (let i = 1; i < 4; i++) pfeiler(m, s * R, R - L * i / 4, 0.42, H + 0.34, { c: STEIN }); for (const z of [R, zb]) eckbau(m, s * (R + 0.24 - eb / 2), z > 0 ? z + 0.24 - eb / 2 : z - 0.02 + eb / 2, eb, eh, STEIN);
    pfeiler(m, s * 1.0, R, 0.46, H + 0.95, { c: STEIN }); m.at(s * 1.0, 0, R - 0.23, PI, m => fackel(m, 0, H + 0.35, 0));
  } schlot(m, 0, T + 0.5, cz - h * 0.45, l ? 1.15 : 1.0);
  lagerfeuer(m); ziehbrunnen(m, 3.38, 0.1); staender(m, 3.9, 0.02, 3.1, -PI / 2); m.logs(-3.45, 0.02, 0.6, 0.9, 3, { r: 0.075 }); m.barrel(-3.85, 0.02, 0.1); m.barrel(-3.85, 0.02, -0.25, 0.13, 0.32); verwittern(m, 0.7);
}
// Eckbau der Hofmauer: vier gleiche Würfel, jeder mit demselben flachen Bleidach
function eckbau(m, x, z, b, h, c) {
  const st = { c, lay: LAY.ASHLAR }; m.at(x, 0, z, 0, m => { kiste(m, -b / 2 - 0.05, b / 2 + 0.05, -0.35, 0.3, -b / 2 - 0.05, b / 2 + 0.05, BRUCH); kiste(m, -b / 2, b / 2, 0.3, h, -b / 2, b / 2, st, 'bt'); kiste(m, -b / 2 - 0.05, b / 2 + 0.05, h, h + 0.09, -b / 2 - 0.05, b / 2 + 0.05, KAPPE, ''); if (b < 0.8) return; kiste(m, -b / 2 - 0.03, b / 2 + 0.03, h - 0.4, h - 0.32, -b / 2 - 0.03, b / 2 + 0.03, KAPPE, ''); zelt(m, 0, h + 0.07, 0, b / 2 - 0.02, b * 0.42, BLEI, { k: 0.6, f: 0.36, knauf: 0 }); seiten(m, m => spalt(m, 0, h - 0.95, b / 2 - BO + 0.01, 0.4)); });
}
// Flache Wandvorlage: Quader nach vorn, glatte Kanten (die Fugentextur würde auf dem schmalen Streifen flimmern). zu: Seite, die an der Ecke weiterläuft
const lisene = (m, x0, x1, y0, y1, z0, z, o, zu) => { kiste(m, x0, x1, y0, y1, z0, z, o, 'bntew'); kiste(m, x0, x1, y0, y1, z0, z, { c: dim(o.c, 0.96), lay: LAY.PLAIN }, 'bnts' + zu); };
// Rundbogenfries über einem Feld: unten kleine Bögen auf Konsolen, darüber geschlossene Fläche
function rundbogenfries(m, x, w, y0, y1, z0, z, o) {
  const n = max(2, round(w / 0.36)), b = w / n, r = b * 0.36, yk = y0; for (let i = 0; i < n; i++) { const c = x - w / 2 + b * (i + 0.5), B = bogenpunkte(c, yk, r, 4), top = yk + r + 0.05; for (let k = 0; k < 4; k++) { vieleck(m, [B[k + 1], B[k], [B[k][0], top], [B[k + 1][0], top]], z, o); q4(m, B[k + 1][0], B[k + 1][1], z, B[k + 1][0], B[k + 1][1], z0, B[k][0], B[k][1], z0, B[k][0], B[k][1], z, { ...o, ao: 0.6 }); } for (const s of [-1, 1]) { const a = c + s * r, e = c + s * b / 2, x0 = min(a, e), x1 = max(a, e); kiste(m, x0, x1, yk - 0.1, top, z0, z, o, 'nt'); } }
  kiste(m, x - w / 2, x + w / 2, y0 + r + 0.05, y1, z0, z, o, 'nbtew');
}

export const K1 = { zwiesel, gerwig, volkmar };
