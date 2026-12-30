// Die Truppen: 22 Figuren. Waffen gehoeren zur Figur und sind immer sichtbar: in Kampf und Marsch in der Hand, bei Arbeit und Klettern weggesteckt.
// Knochen WP = rechte Hand oder schraeg ueber dem Ruecken, WH = rechte Hand oder linke Huefte, WL und WS = linker Arm oder Ruecken (WS liegt enger an), WA = nur in bewaffneten Bewegungen.
// Herrschaftsfarbe ist Tuch, das der Herr stellt, und liegt dort, wo man es von oben und von hinten sieht. Aufgebot und Handwerker: die Gugel. Schützen und Geworbene: dazu der Rock. Gerüstete: der ganze Waffenrock.
// Schilde stehen in der Farbe des Herrn und tragen ein helles Zeichen, den Querbalken. Ärmel, Hosen, Kittel und Leder bleiben ungefärbt oder blass (farben.js), daran unterscheiden sich die Truppen.
import { lin, LAY } from './mesh.js';
import { B } from './rig.js';
import { man, cl, le, me, wo, mail, fur, TEAM, SKIN, HAIR, VAR2, shade, vec, HATS, over, pouch, collar, drape, front, D } from './body.js';
import { bowMesh, xbowMesh, axeHead, swordMesh, dagger, blade, STEEL, IRON, ASH, DARK, ROPE, GLOW } from './props.js';
import { tunic, sash, quiver, flat, chain, soldat, WHITE, GOLD } from './people.js';
import { WOLLE, LEINEN, KRAPP, WAID, GRUEN, SCHWARZ, LEDER, PELZ, METALL, HOLZ, PFLANZE, ERDE } from './farben.js';

const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
const LINE = cl(LEINEN.hell), GLOVE = le(LEDER.hell), STAHL = me(METALL.stahl), KETTE = mail(METALL.kette);
const TIEF = shade(TEAM(), 0.62); // dasselbe Tuch, satter gefaerbt: Umhaenge heben sich vom Rock ab
// Schulterstueck des Waffenrocks: liegt ueber der Ruestung, nur am Hals schaut die Kette heraus. Von oben ist das die groesste Flaeche des Mannes
const JOCH = { paint: i => i > 1 ? KETTE : null }, JOCHBAHN = { paint: (i, j, a) => i > 1 || !front(a, 60) && !front(a + PI, 60) ? KETTE : null };
// Rock vom Herrn zum eigenen Kittel. Der Rumpf darunter traegt bis zum Guertel dieselbe Farbe, sonst sticht er durch den Rockbund
const ROCK = { coatC: TEAM(), paint: i => i === 0 ? TEAM() : null };
// heller Saum am Waffenrock der Gerüsteten, wie an der Rossdecke
const borte = (m, w, coat, h = 0.028) => drape(m, LINE, coat[0], coat[0] + h, 18, 378, { w, over: over({ coat }), n: 10, inner: 0, out: 0.004 });
// ---------- Bewegungsfassungen je Bewaffnung ----------
const both = (s, gait = 'walk', o) => ({ idle: 'idle' + s, walk: gait + s, run: 'run' + s, gallop: 'run' + s, ...o });
const TWO = { slash: 'slashTh', stab: 'stabTh', smash: 'smashTh', block: 'blockTh' }, PIKE = { slash: 'stabPk', stab: 'stabPk', smash: 'stabPk', block: 'blockPk' };
const hemline = o => ({ paint: i => i === 0 ? o : null }); // farbiger Saum

// ---------- Schilde: Mitte = Griff, Vorderseite +z ----------
// Querzeilen P = [y, halbe Breite] von unten nach oben, leicht gewoelbt. Feld in Herrschaftsfarbe, balken = Zeile des hellen Querbalkens
function plateShield(m, P, o = {}) {
  const X = [-1, -0.34, 0.34, 1], at = (x, y, d = 0) => vec(x, y, 0.030 - x * x * (o.bow ?? 2.2) - y * y * 0.10 + d), rim = le(LEDER.dunkel), back = wo(HOLZ.eiche);
  for (let i = 0; i < P.length - 1; i++) {
    const [y0, a] = P[i], [y1, b] = P[i + 1]; for (let j = 0; j < 3; j++) m.quad(at(X[j] * a, y0), at(X[j + 1] * a, y0), at(X[j + 1] * b, y1), at(X[j] * b, y1), i === o.balken ? LINE : TEAM());
    m.quad(at(b, y1, -0.014), at(a, y0, -0.014), at(-a, y0, -0.014), at(-b, y1, -0.014), back);
    for (const s of [1, -1]) { const p = [at(s * Math.max(0, a - 0.013), y0, 0.005), at(s * a, y0, 0.002), at(s * b, y1, 0.002), at(s * (b - 0.013), y1, 0.005), at(s * a, y0, -0.014), at(s * b, y1, -0.014)], q = (e, f, g, h) => s > 0 ? m.quad(p[e], p[f], p[g], p[h], rim) : m.quad(p[f], p[e], p[h], p[g], rim); q(0, 1, 2, 3); q(1, 4, 5, 2); }
  }
  const [y, w] = P[P.length - 1], t = y + (o.top || 0); for (const s of [-1, 1]) m.rod(s * w, y, at(w, y, -0.004).z, 0, t, at(0, t, -0.004).z, 0.0075, { ...rim, n: 3, cap: '' });
}
const kite = m => { m.move(0, 0.02, 0.035); plateShield(m, [[-0.27, 0.0002], [-0.13, 0.066], [0.030, 0.112], [0.080, 0.114], [0.12, 0.112], [0.165, 0.070]], { top: 0.02, balken: 2 }); m.ball(0, 0.055, 0.034, 0.023, 0.023, 0.014, { ...STEEL, n: 6, nv: 2 }); };
const heater = m => { m.move(0, 0.02, 0.035); plateShield(m, [[-0.225, 0.0002], [-0.125, 0.078], [0.010, 0.139], [0.066, 0.142], [0.140, 0.146]], { balken: 2 }); };
const round = r => m => { m.move(0, 0.01, 0.052); m.rotX(PI / 2); m.loft([[-0.018, r], [0.002, r * 1.02], [0.010, r * 0.90]], { ...me(METALL.eisen), n: 12, cap: 'b', capO: wo(HOLZ.eiche) }); m.loft([[0.008, r * 0.92], [0.020, r * 0.54], [0.026, r * 0.32]], { n: 12, crease: 2, paint: i => i ? LINE : TEAM() }); m.loft([[0.022, r * 0.35], [0.044, r * 0.20], [0.050, 0]], { ...STEEL, n: 6 }); };
// ---------- Ruestungsteile ----------
const spear = (L0, L1, r = 0.0100, k = 1) => m => { m.loft([[L0, r], [L1, r * 0.9]], { ...ASH, n: 5, cap: 'b' }); m.loft([[L1 - 0.045, r + 0.004], [L1 - 0.012, r + 0.004]], { ...IRON, n: 5 }); m.loft([[L1 - 0.012, 0.012], [L1 + 0.025 * k, 0.024 * k, 0.008], [L1 + 0.13 * k, 0, 0]], { ...STEEL, n: 4 }); };
const pads = (m, o, r = 0.060) => { for (const s of [-1, 1]) m.on(s > 0 ? B.UAL : B.UAR, m => m.loft([[0.676, r * 1.02, r * 1.10, s * 0.150, 0], [0.716, r * 0.92, r, s * 0.146, 0], [0.746, 0, 0, s * 0.138, 0]], { ...o, n: 7, crease: 1.4, inner: false }), true); };
const cuffs = (m, o) => { for (const [F, s] of [[B.FAL, 1], [B.FAR, -1]]) m.on(F, m => m.loft([[0.412, 0.031, 0.032, s * 0.137, 0], [0.455, 0.036, 0.037, s * 0.137, 0]], { ...o, n: 6 }), true); };
const band = (m, y, h, o, r = 1) => m.on(B.TOR, m => m.loft([[y, 0.114 * r, 0.098 * r, 0, 0.002], [y + h, 0.117 * r, 0.100 * r, 0, 0.003]], { ...o, n: 8, a0: PI / 8, a1: PI / 8 + TAU }), true);
const browband = (m, o) => m.on(B.HEAD, m => m.loft([[0.893, 0.0990, 0.1035, 0, -0.005], [0.914, 0.0950, 0.0995, 0, -0.006]], { ...o, n: 8, a0: PI / 8, a1: PI / 8 + TAU }), true);
const surcoat = o => ({ top: TEAM(), coat: [0.285, 0.68], hose: cl(WOLLE.schiefer), glove: GLOVE, bootH: 0.18, ...o });
// Wimpel am Schaft: a = unterer, b = oberer Ansatz, L = Laenge. Zwei gespreizte Zungen, damit er aus jeder Richtung zu sehen ist
const wimpel = (m, a, b, L) => { for (const s of [-1, 1]) m.poly([[0, a, -0.008], [s * L * 0.42, a + (b - a) * (s > 0 ? 0.30 : 0.55), -L * 0.9], [0, b, -0.008]], { ...TEAM(), sway: p => Math.min(1, Math.max(0, -p.z * 3)) }); };
// Tontopf mit Pech, Flamme
const potMesh = (m, k = 1, n = 6) => { m.loft([[-0.040 * k, 0.022 * k], [-0.008 * k, 0.040 * k], [0.024 * k, 0.023 * k], [0.036 * k, 0.027 * k]], { ...flat(ERDE.ton), n, cap: 'b' }); m.loft([[0.028 * k, 0.024 * k], [0.029 * k, 0]], { ...flat('#1c1512'), n, crease: 3 }); };
const flame = (m, y) => { for (const [x, z, r, h, c] of [[0, 0, 0.026, 0.110, '#ff8a2a'], [0.010, 0.006, 0.016, 0.080, '#ffd060'], [-0.010, -0.004, 0.015, 0.086, '#ff6a1e']]) m.loft([[y, r * 0.6, r * 0.6, x, z], [y + h * 0.35, r, r, x, z], [y + h, 0, 0, 0, 0]], { c: lin(c), lay: LAY.EMBER, n: 3, sway: 0.35 }); };
// Fahnentuch: weht vom Mast (y-Achse) nach hinten (-z), am Ende eingekerbt
function flagMesh(m, L, H, y0) {
  const N = 5, z = i => -0.014 - L * i / N, off = i => 0.022 * sin(i * 1.3) * (i / N), y = k => y0 + H * [0, 0.38, 0.62, 1][k], sway = (p, q) => Math.min(1, Math.max(0, -q.z / L)) * 1.5;
  for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const o = { ...(j === 1 ? LINE : TEAM()), sway }, a = vec(off(i), y(j), z(i)), e = vec(off(i), y(j + 1), z(i)); if (i === N - 1 && j === 1) { const t = vec(off(i) * 1.2, y0 + H / 2, z(i + 0.35)); m.tri3(a, e, t, o); m.tri3(e, a, t, o); } else { const b = vec(off(i + 1), y(j), z(i + 1)), d = vec(off(i + 1), y(j + 1), z(i + 1)); m.quad(a, b, d, e, o); m.quad(b, a, e, d, o); } }
}
function crown(m) { // Reif mit fuenf Zacken und Steinen
  m.on(B.HEAD, m => { m.loft([[0.900, 0.0995, 0.104, 0, -0.005], [0.937, 0.104, 0.109, 0, -0.005]], { ...GOLD, n: 8, inner: true, thick: 0.006 });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; m.push(); m.move(cos(a) * 0.105, 0.932, sin(a) * 0.110 - 0.005); m.rotY(PI / 2 - a); if (i % 2) m.poly([[-0.021, 0, 0], [0.021, 0, 0], [0, 0.048, 0.004]], GOLD); else m.quad(vec(-0.010, -0.022, 0.003), vec(0.010, -0.022, 0.003), vec(0.010, -0.004, 0.003), vec(-0.010, -0.004, 0.003), flat(i % 4 ? KRAPP.dunkel : WAID.satt)); m.pop(); } }, true);
}

const PAVESE_STAND = ['paveseStand'], PAVESE_BACK = ['paveseRuecken'];
const PAVESE_TOOLS = {
  idle: PAVESE_STAND, guard: PAVESE_STAND, aim: PAVESE_STAND, shoot: PAVESE_STAND, xshoot: PAVESE_STAND, xload: PAVESE_STAND, parry: PAVESE_STAND, flinch: PAVESE_STAND,
  walk: PAVESE_BACK, run: PAVESE_BACK, carry: PAVESE_BACK, charge: PAVESE_BACK, rueck: PAVESE_BACK, seitL: PAVESE_BACK, seitR: PAVESE_BACK,
  flucht: PAVESE_BACK, hinken: PAVESE_BACK, torkeln: PAVESE_BACK, climb: PAVESE_BACK,
  fall: PAVESE_BACK, fallA: PAVESE_BACK, fallHB: PAVESE_BACK, fallHL: PAVESE_BACK, fallHR: PAVESE_BACK, fallB: PAVESE_BACK, fallVL: PAVESE_BACK, fallVR: PAVESE_BACK, dead: PAVESE_BACK,
};
// Hellebarde: langer Eschenschaft mit breitem Beilblatt (+z), langer Stichspitze (+y) und gebogenem Reißhaken (-z)
const halberd = m => {
  m.loft([[-0.62, 0.0115], [0.80, 0.0112]], { ...ASH, n: 5, cap: 'tb' });
  m.loft([[-0.62, 0.0138], [-0.57, 0.0132]], { ...IRON, n: 5 });
  m.loft([[0.66, 0.0145], [0.82, 0.0140]], { ...IRON, n: 5 });
  wimpel(m, 0.44, 0.60, 0.20);
  // breite Beilklinge vorn (+z)
  blade(m, [[0.67, 0.013, 0.010], [0.61, 0.105, 0], [0.73, 0.132, 0], [0.85, 0.102, 0], [0.81, 0.013, 0.010]], STEEL);
  // lange Stichspitze nach oben (+y)
  m.loft([[0.80, 0.015, 0.012], [0.86, 0.019, 0.008], [1.14, 0, 0]], { ...STEEL, n: 4 });
  // gebogener Reißhaken hinten (-z) gegen Reiter
  blade(m, [[0.71, -0.013, 0.009], [0.67, -0.088, 0.004], [0.61, -0.108, 0], [0.74, -0.098, 0], [0.79, -0.013, 0.009]], IRON);
};

export const TROOPS = {
  // Bauernaufgebot: Heugabel, Gugel vom Herrn, der Kittel ist der eigene und ungefärbt
  militia: { s: 1.0, clips: both('Sf', 'jog', TWO), make: m => {
    man(m, { ...tunic(cl(WOLLE.hell), VAR2()), hood: [TEAM(), false, { r: 1.06 }], hat: ['felt', { c: WOLLE.schiefer, r: 0.155 }], beard: 'short', hair: 'short', bootH: 0.14, x: m => pouch(m) });
    m.on(B.WP, m => { m.loft([[-0.58, 0.012], [0.40, 0.011]], { ...ASH, n: 5, cap: 'b' }); wimpel(m, 0.22, 0.38, 0.24); m.rod(-0.052, 0.41, 0, 0.052, 0.41, 0, 0.009, { ...IRON, n: 3 }); for (const x of [-0.048, 0, 0.048]) m.rod(x, 0.41, 0, x * 1.08, 0.60, 0.012, 0.0075, { ...STEEL, r1: 0.0025, n: 3, cap: '' }); });
  } },
  archer: { s: 1.0, clips: both('Bw', 'jog'), make: m => {
    soldat(m, { ...tunic(cl(WOLLE.grau), cl(WOLLE.schiefer)), ...ROCK, hood: [TEAM(), true, { tail: 0.7, r: 1.06 }], sleeve: cl(LEINEN.dunkel, { sl: 1 }), glove: GLOVE, bootH: 0.18, beard: 'short', coat: [0.300, 0.65], x: m => { quiver(m); sash(m, le(LEDER.mittel), 1, { kragen: 1 }); } }, { v: 0, h: 0, saum: 0 });
    bowMesh(m, B.WL, B.WN, B.WA);
  } },
  // Armbruster traegt die Setztartsche auf dem Ruecken
  xbowman: { s: 1.02, clips: { ...both('Xb', 'heavy'), aim: 'xaim', shoot: 'xshoot', xload: ['xload', 'xloadHinge', 'xloadLow', 'xloadLeft', 'xloadRight'] }, make: m => {
    man(m, { ...surcoat({ sleeve: cl(LEINEN.dunkel, { sl: 1 }), hose: cl(WOLLE.schiefer), w: 1.05, beard: 'stache' }), collar: [TEAM(), 1.04, JOCH], x: m => {
      HATS.kettle(m, { c: METALL.stahl }); m.on(B.PEL, m => { m.move(0.120, 0.40, 0.02); m.loft([[-0.085, 0.024, 0.030], [0.045, 0.030, 0.038]], { ...le(LEDER.hell), n: 5, cap: 'b' }); m.box(0, 0.045, 0, 0.016, 0.028, 0.052, cl(LEINEN.dunkel)); }, true);
      m.on(B.TOR, m => { m.move(0, 0.56, -0.135); m.rotY(PI); plateShield(m, [[-0.24, 0.112], [-0.06, 0.122], [0.050, 0.118], [0.112, 0.114], [0.225, 0.106]], { bow: 2.6, balken: 2 }); }, true);
    } }); xbowMesh(m, B.WP, B.WN, B.WA);
  } },
  spearman: { s: 1.02, clips: both('Sp', 'jog'), make: m => { man(m, { ...surcoat({ sleeve: cl(LEINEN.dunkel, { sl: 1 }), beard: 'full' }), collar: [TEAM(), 1.05, JOCH], hat: ['nasal', { c: METALL.stahl }], x: m => m.on(B.HEAD, m => m.loft([[0.752, 0.066, 0.066, 0, 0.002, 0, 0.8], [0.800, 0.090, 0.092, 0, 0], [0.866, 0.0975, 0.1015, 0, -0.003]], { ...KETTE, n: 8, a0: PI / 8, a1: PI / 8 + TAU, paint: (i, j, a) => sin(a) > 0.72 ? false : null }), true) }); m.on(B.WP, m => { spear(-0.60, 0.72)(m); wimpel(m, 0.52, 0.66, 0.18); }); m.on(B.WS, kite); } },
  // Langspiesser: Kettenhemd, Wappentuch vorn und hinten
  pikeman: { s: 1.04, clips: { ...both('Pk', 'heavy'), ...PIKE }, make: m => {
    man(m, { top: KETTE, coatC: KETTE, coat: [0.290, 0.62], sleeve: KETTE, w: 1.10, arm: 1.12, hose: cl(WOLLE.schiefer), shin: STAHL, boot: le(LEDER.dunkel), bootH: 0.09, glove: GLOVE, collar: [TEAM(), 1.06, JOCHBAHN], beard: 'stache', x: m => {
      HATS.kettle(m, { c: METALL.stahl }); m.on(B.HEAD, m => m.loft([[0.752, 0.064, 0.064, 0, 0.004, 0.5, 0.8], [0.800, 0.088, 0.090, 0, 0.001], [0.880, 0.0965, 0.1005, 0, -0.004]], { ...KETTE, n: 8, a0: PI / 8, a1: PI / 8 + TAU, b2: B.TOR, paint: (i, j, a) => sin(a) > 0.72 ? false : null }), true);
      drape(m, TEAM(), 0.20, 0.50, 226, 314, { w: 1.10, over: [0.290, 0.62], n: 4 }); m.on(B.TOR, m => { for (const e of [90, 270]) m.loft([[0.500, 0.110, 0.095, 0, 0.002, 0.5], [0.565, 0.112, 0.097, 0, 0.002], [0.640, 0.130, 0.101, 0, 0.001], [0.690, 0.112, 0.090, 0, 0]], { ...TEAM(), n: 3, a0: (e - 46) * D, a1: (e + 46) * D, b2: B.PEL }); }, true); drape(m, TEAM(), 0.20, 0.50, 46, 134, { w: 1.10, over: [0.290, 0.62], n: 4 });
    } }); m.on(B.WP, m => { spear(-0.62, 1.66, 0.0105, 1.1)(m); wimpel(m, 1.40, 1.58, 0.26); });
  } },
  maceman: { s: 1.02, clips: both('Sh', 'jog', { slash: 'smash' }), make: m => {
    soldat(m, { ...tunic(le(LEDER.hell), cl(WOLLE.schiefer)), w: 1.08, arm: 1.14, sleeve: cl(WOLLE.grau, { sl: 0.55 }), coatC: TEAM(), coat: [0.300, 0.7], paint: (i, j) => i === 0 ? TEAM() : i < 4 && j % 2 ? le(LEDER.mittel) : null, hat: ['nasal', { c: METALL.stahl }], beard: 'full', glove: le(LEDER.mittel), bootH: 0.20, collar: [TEAM(), 1.10] }, { v: 0, h: 0, saum: 0 });
    m.on(B.WH, m => { m.loft([[-0.075, 0.012], [0.22, 0.0125]], { ...DARK, n: 5, cap: 'b' }); m.ball(0, 0.245, 0, 0.038, 0.044, 0.038, { ...IRON, n: 6, nv: 3 }); for (let i = 0; i < 6; i++) { m.push(); m.move(0, 0.245, 0); m.rotY(i / 6 * TAU); m.quad(vec(0.022, -0.034, 0.008), vec(0.062, 0, 0), vec(0.022, 0.034, 0.008), vec(0.020, 0, 0.012), STEEL); m.quad(vec(0.022, 0.034, -0.008), vec(0.062, 0, 0), vec(0.022, -0.034, -0.008), vec(0.020, 0, -0.012), STEEL); m.pop(); } m.rod(0, 0.28, 0, 0, 0.318, 0, 0.012, { ...STEEL, r1: 0.002, n: 4, cap: '' }); });
    m.on(B.WS, round(0.118));
  } },
  swordsman: { s: 1.06, clips: both('Sh', 'heavy'), make: m => {
    man(m, { top: TEAM(), coat: [0.200, 0.85, { n: 10 }], sleeve: KETTE, w: 1.14, arm: 1.20, hose: KETTE, shin: STAHL, boot: le(LEDER.dunkel), bootH: 0.09, glove: STAHL, leg: 1.08, mask: 2, hat: ['great', { c: METALL.stahl }], collar: [TEAM(), 1.06, JOCH], x: m => { pads(m, STAHL, 0.066); borte(m, 1.14, [0.200, 0.85, { n: 10 }]); } });
    m.on(B.WH, m => swordMesh(m, 0.46)); m.on(B.WS, heater);
  } },
  // Ritter: Reiter mit Lanze, das Ross ist eine zweite, bildgleich laufende Gruppe (destrier)
  knight: { s: 1.04, more: ['destrier'], noTools: 1, ride: 1, clips: { idle: 'idleKn', walk: 'walkKn', carry: 'walkKn', ride: 'rideKn', run: 'rideKn', charge: 'runKn', gallop: 'runKn', slash: 'hRitter', slash2: 'iRitter', smash: 'hRitter', stab: 'stabKn', throw: 'stabKn', fall: 'fallKn', dead: 'deadKn' }, make: m => {
    man(m, { top: TEAM(), coatC: TEAM(), coat: [0.270, 0.75, { n: 8, fold: 0 }], sleeve: KETTE, w: 1.12, arm: 1.16, hose: KETTE, shin: STAHL, boot: STAHL, bootH: 0.09, glove: STAHL, an: 5, mask: 2, collar: [TEAM(), 1.05, JOCH], x: m => {
      m.on(B.HEAD, m => { m.loft([[0.752, 0.072, 0.078, 0, 0.002], [0.800, 0.092, 0.098, 0, 0.004], [0.866, 0.100, 0.108, 0, 0.004], [0.918, 0.090, 0.098, 0, 0.000], [0.975, 0, 0, 0, -0.008]], { ...STAHL, n: 8, a0: PI / 8, a1: PI / 8 + TAU, crease: 0.9 }); const G = [[0.768, 0.084], [0.800, 0.0985], [0.866, 0.1080], [0.918, 0.0945], [0.945, 0.066]]; for (let i = 0; i < 4; i++) { const [y0, z0] = G[i], [y1, z1] = G[i + 1]; m.quad(vec(-0.0075, y0, z0), vec(0.0075, y0, z0), vec(0.0075, y1, z1), vec(-0.0075, y1, z1), IRON); } // die Spange folgt der Helmwoelbung
        const slit = (x0, z0, x1, z1) => m.quad(vec(x0, 0.850, z0), vec(x1, 0.850, z1), vec(x1, 0.862, z1), vec(x0, 0.862, z0), flat('#15130f')); slit(-0.037, 0.1050, 0.037, 0.1050); slit(0.037, 0.1050, 0.056, 0.0850); slit(-0.056, 0.0850, -0.037, 0.1050); }, true);
      m.on(B.TOR, m => { m.move(0.118, 0.470, 0.015); m.rotZ(0.10); m.rotX(PI + 0.55); m.rod(0, -0.055, 0, 0, 0.035, 0, 0.0115, { ...le(LEDER.mittel), n: 4, cap: '' }); m.box(0, 0.032, 0, 0.018, 0.016, 0.115, GOLD); m.loft([[0.045, 0.010, 0.022], [0.38, 0.007, 0.014]], { ...le(LEDER.dunkel), n: 5, cap: 't' }); }, true);
    } });
    m.on(B.WP, m => { m.loft([[-0.42, 0.014], [-0.10, 0.016], [-0.06, 0.038], [-0.045, 0.012], [0.90, 0.009]], { ...ASH, n: 4, cap: 'b', paint: i => i === 2 ? STEEL : null }); m.loft([[0.89, 0.012], [0.92, 0.016, 0.007], [1.02, 0, 0]], { ...STEEL, n: 4 }); m.poly([[0, 0.72, -0.008], [0, 0.745, -0.17], [0, 0.79, -0.10], [0, 0.85, -0.18], [0, 0.86, -0.008]], { ...TEAM(), sway: p => Math.min(1, Math.max(0, -p.z * 3)) }); });
    m.on(B.WS, heater);
  } },
  // Streitbarer Klosterbruder: Kutte, Tonsur, eisenbeschlagener Stab. Farbe an Kragenrand, Strick und Saum
  monk: { s: 1.02, clips: both('Th', 'heavy', TWO), make: m => {
    const s = { top: cl(WOLLE.kutte), sleeve: cl(WOLLE.kutte), wide: 1.1, fat: 0.55, w: 1.06, hose: SKIN, barefoot: 1, bootH: 0, shoe: le(LEDER.mittel), short: 1, coat: [0.105, 0.86, { n: 10, fold: 1.3 }], hood: [TEAM(), false, { r: 1.04 }], hair: 'tonsure', beard: 'full', belt: ROPE, beltO: { buckle: 0 }, frown: 1 };
    man(m, { ...s, x: m => m.on(B.PEL, m => m.rod(-0.05, 0.485, 0.112, -0.055, 0.27, 0.172, 0.008, { ...ROPE, n: 4 }), true) });
    m.on(B.WP, m => { m.loft([[-0.55, 0.0135], [0.55, 0.0135]], { ...ASH, n: 6, cap: 'tb' }); wimpel(m, 0.30, 0.45, 0.22); for (const y of [-0.52, 0.50]) m.loft([[y - 0.02, 0.0175], [y + 0.03, 0.0175]], { ...IRON, n: 6 }); });
  } },
  ladder: { s: 1.0, clips: both('Ld', 'jog'), make: m => {
    soldat(m, { ...tunic(cl(WOLLE.grau), cl(WOLLE.schiefer)), sleeve: cl(LEINEN.dunkel, { sl: 0.6 }), coat: [0.300, 0.62], hood: [TEAM(), false, { r: 1.06 }], hat: ['kettle', { c: METALL.stahl }], hair: 'short', beard: 'stache', bootH: 0.17, glove: GLOVE }, { v: 0, h: 0 });
    m.on(B.WA, m => { for (const s of [-1, 1]) m.rod(0, -1.12, s * 0.105, 0, 1.12, s * 0.105, 0.0175, { ...ASH, n: 4 }); for (let i = 0; i < 9; i++) m.rod(0, -1.0 + i * 0.25, -0.105, 0, -1.0 + i * 0.25, 0.105, 0.011, { ...wo(HOLZ.hell), n: 4, cap: '' }); });
  } },
  // Ruestmeister: Schurz, Plaene auf dem Ruecken, Hammer und Zirkel am Guertel
  engineer: { s: 1.0, clips: { walk: 'jog' }, tools: { hammer: ['hammer', 'chisel'], pour: ['pail'], stir: null, /* Winde drehen */ slash: ['hammer'], smash: ['hammer'], stab: ['hammer'], block: ['hammer'], guard: ['hammer'], parry: ['hammer'], flinch: ['hammer'], salute: ['hammer'] }, make: m => soldat(m, { ...tunic(cl(WOLLE.dunkel), cl(WOLLE.schiefer)), sleeve: cl(LEINEN.hell, { sl: 0.65 }), hood: [TEAM(), false, { r: 1.04 }], apron: [le(LEDER.hell), 0.21, { bib: 1, wide: 64 }], hair: 'ring', ears: 1, beard: 'full', bootH: 0.18, x: m => {
    browband(m, le(LEDER.mittel)); m.on(B.TOR, m => { m.move(0.02, 0.60, -0.115); m.rotZ(0.9); for (const [x, c] of [[-0.022, LEINEN.hell], [0.022, LEINEN.dunkel]]) m.loft([[-0.16, 0.022, 0.022, x], [0.16, 0.022, 0.022, x]], { ...flat(c), n: 6, cap: 'tb', capO: flat(LEINEN.dunkel) }); }, true);
    m.on(B.PEL, m => { m.rod(-0.118, 0.485, 0.02, -0.135, 0.34, 0.03, 0.0095, { ...ASH, n: 4, cap: '' }); m.box(-0.117, 0.475, 0.02, 0.028, 0.030, 0.075, IRON); for (const x of [-0.012, 0.012]) m.rod(0.112, 0.475, 0.04, 0.122 + x, 0.36, 0.05, 0.005, { ...STEEL, r1: 0.002, n: 3, cap: '' }); }, true);
  } }, { v: 0, h: 0 }) },
  sapper: { s: 1.0, clips: both('Th', 'jog', TWO), make: m => {
    soldat(m, { ...tunic(cl(WOLLE.dunkel), cl(WOLLE.schiefer)), hood: [cl(WOLLE.schiefer), true, { point: 1, collar: 0 }], collar: [TEAM(), 1.06], sleeve: cl(WOLLE.dunkel, { sl: 0.7 }), apron: [le(LEDER.mittel), 0.26], beard: 'full', bootH: 0.22, boot: le(LEDER.dunkel), glove: GLOVE, x: m => m.on(B.TOR, m => { m.move(0, 0.545, -0.125); m.rotZ(PI / 2); m.loft([[-0.085, 0.040], [0.085, 0.040]], { ...cl(LEINEN.dunkel), n: 7, cap: 'tb' }); }, true) }, { v: 0, h: 0 });
    m.on(B.WP, m => { m.loft([[-0.22, 0.0125], [0.34, 0.0135]], { ...ASH, n: 5, cap: 'tb' }); const P = [[0.290, -0.150, 0.004], [0.320, -0.08, 0.011], [0.328, 0, 0.015], [0.320, 0.08, 0.011], [0.280, 0.165, 0.003]]; for (let i = 0; i < 4; i++) m.rod(0, P[i][0], P[i][1], 0, P[i + 1][0], P[i + 1][1], P[i][2], { ...STEEL, r1: P[i + 1][2], n: 4, cap: '' }); });
  } },

  // ---------- Soeldner ----------
  // Waldschuetze: Umhang aus Laub und Tuchfetzen, farbige Schaerpe
  ranger: { s: 1.0, clips: both('Bw', 'jog'), make: m => {
    soldat(m, { an: 5, ...tunic(cl(GRUEN.blass), cl(WOLLE.schiefer)), hood: [cl(GRUEN.dunkel), true, { point: 1, collar: 0 }], collar: [TEAM(), 1.04], cape: [cl(GRUEN.dunkel), 0.28, { paint: (i, j) => i === 0 && j % 3 === 1 ? TEAM() : (i * 2 + j) % 3 === 0 ? cl(GRUEN.hell) : null }], bootH: 0.22, boot: le(LEDER.mittel), glove: GLOVE, beard: 'short', x: m => {
      quiver(m); m.on(B.TOR, m => { for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + (i % 2) * 0.2, y = 0.652 + (i % 3) * 0.018, r = 1.04 - (i % 3) * 0.10; m.push(); m.move(cos(a) * 0.158 * r, y, sin(a) * 0.112 * r); m.rotY(PI / 2 - a); m.rotX(-0.45); m.quad(vec(0, -0.034, 0.012), vec(0.020, -0.002, 0.008), vec(0, 0.028, 0), vec(-0.020, -0.002, 0.008), fur([PFLANZE.laub, PFLANZE.laubHell, PFLANZE.laubDunkel][i % 3])); m.pop(); } }, true); sash(m, le(LEDER.mittel), -1, { kragen: 1 });
    } }, { v: 0, h: 0, saum: 0 }); bowMesh(m, B.WL, B.WN, B.WA, { h: 0.37, wood: wo(HOLZ.dunkel) });
  } },
  javelin: { s: 1.0, clips: both('Sp', 'jog', { slash: 'stab', smash: 'stab' }), make: m => {
    soldat(m, { ...tunic(cl(WOLLE.hell), null), ...ROCK, hose: SKIN, sleeve: { ...SKIN, sl: 0 }, arm: 1.06, coat: [0.325, 0.9, { fold: 1.6 }], bootH: 0.17, boot: le(LEDER.hell), hair: 'wild', beard: 'goat', belt: le(LEDER.dunkel), x: m => {
      browband(m, TEAM()); cuffs(m, le(LEDER.mittel)); m.on(B.TOR, m => { m.move(-0.03, 0.60, -0.120); m.rotZ(-0.30); m.loft([[-0.16, 0.030], [0.06, 0.036]], { ...le(LEDER.mittel), n: 6, cap: 'b' }); for (const [x, z] of [[-0.014, 0], [0.014, 0.008], [0, -0.014]]) { m.rod(x, 0.04, z, x * 1.4, 0.34, z * 1.4, 0.0065, { ...ASH, n: 3, cap: '' }); m.loft([[0.335, 0.010, 0.010, x * 1.4, z * 1.4], [0.41, 0, 0, x * 1.4, z * 1.4]], { ...STEEL, n: 4 }); } }, true);
    } }, { v: 0, h: 0, saum: 0 }); m.on(B.WP, spear(-0.36, 0.46, 0.0095, 0.8)); m.on(B.WL, round(0.098));
  } },
  // Axtkaempfer: Haube aus Baerenfell mit runden Ohren
  axeman: { s: 1.05, clips: both('Th', 'jog', TWO), make: m => {
    const bear = fur(PELZ.braun); soldat(m, { ...tunic(cl(WOLLE.grau), cl(WOLLE.schiefer)), ...ROCK, w: 1.14, arm: 1.24, sleeve: { ...SKIN, sl: 0 }, beard: 'long', frown: 2, collar: [bear, 1.14], coat: [0.290, 0.72], bootH: 0.21, boot: bear, glove: le(LEDER.mittel), x: m => {
      cuffs(m, le(LEDER.dunkel)); sash(m, le(LEDER.mittel), 1, { kragen: 1 }); m.on(B.HEAD, m => { m.loft([[0.756, 0.074, 0.076, 0, -0.012, 0, 0.8], [0.836, 0.106, 0.112, 0, -0.008], [0.900, 0.108, 0.116, 0, -0.008], [0.948, 0.080, 0.090, 0, -0.012], [0.978, 0, 0, 0, -0.014]], { ...bear, n: 9, a0: PI / 2 + PI / 9, a1: PI / 2 + PI / 9 + TAU, inner: i => i < 2, thick: 0.012, crease: 1.3, wave: (a, i) => 1 + 0.03 * sin(a * 5 + i * 2), paint: (i, j, a) => i < 2 && sin(a) > 0.48 ? false : null }); m.ball(0, 0.918, 0.098, 0.036, 0.022, 0.030, { ...bear, n: 6, nv: 3 }); m.ball(0, 0.922, 0.128, 0.011, 0.008, 0.007, { ...flat('#1c1512'), n: 5, nv: 2 }); for (const e of [-1, 1]) m.ball(e * 0.070, 0.965, -0.010, 0.028, 0.030, 0.014, { ...bear, n: 6, nv: 3 }); }, true);
    } }, { v: 0, h: 0, saum: 0 }); m.on(B.WP, m => { m.loft([[-0.26, 0.0135], [0.36, 0.0135]], { ...DARK, n: 5, cap: 'tb' }); axeHead(m, 0.305, 1.45); m.box(0, 0.285, -0.052, 0.026, 0.04, 0.045, IRON); });
  } },
  // Brandwerfer: russig, Brandtopf rechts, Fackel links
  firebug: { s: 0.99, clips: both('Fb', 'jog', { slash: 'throw', smash: 'throw', stab: 'throw' }), make: m => {
    soldat(m, { an: 5, ...tunic(cl(WOLLE.ruß), cl(WOLLE.ruß)), hood: [TEAM(), false, { r: 1.10 }], sleeve: cl(WOLLE.ruß, { sl: 0.8 }), glove: le(LEDER.hell), beard: 'goat', hair: 'wild', hairC: { ...HAIR, cls: 0, c: lin('#6b3f2a') }, apron: [le(LEDER.mittel), 0.24, { bib: 1 }], bootH: 0.18, x: m => {
      m.on(B.HEAD, m => { for (const [x, y, z, w, h] of [[0.045, 0.812, 0.0805, 0.015, 0.009], [-0.038, 0.897, 0.0845, 0.018, 0.007]]) m.quad(vec(x - w, y - h, z), vec(x + w, y - h, z), vec(x + w, y + h, z), vec(x - w, y + h, z), flat('#2b2421')); }, true); m.on(B.PEL, m => { m.move(0.122, 0.40, 0.02); potMesh(m, 0.85, 5); }, true);
    } }, { v: 0, h: 0 }); m.on(B.WP, m => { m.move(0, 0.03, 0); potMesh(m, 1.1); m.loft([[0.036, 0.014], [0.075, 0.018], [0.10, 0]], { ...GLOW, n: 4 }); }); m.on(B.WA, m => { m.loft([[-0.09, 0.011], [0.13, 0.014]], { ...DARK, n: 4, cap: 'b' }); m.loft([[0.12, 0.020], [0.17, 0.026], [0.19, 0.016]], { ...flat('#3a2c22'), n: 5 }); flame(m, 0.18); });
  } },
  // Mauersteiger: dunkel vermummt, Seil und Wurfanker
  climber: { s: 0.98, clips: { walk: 'jog', slash: 'slash', smash: 'slash' }, make: m => {
    soldat(m, { ...tunic(cl(WOLLE.schiefer), cl(WOLLE.ruß)), w: 0.96, hood: [cl(WOLLE.ruß), true, { point: 1, collar: 0 }], collar: [TEAM(), 1.02], glove: le(LEDER.mittel), bootH: 0.14, boot: le(LEDER.dunkel), coat: [0.335, 0.5], mouth: 0, x: m => {
      m.on(B.HEAD, m => m.loft([[0.752, 0.050, 0.046, 0, 0.040], [0.800, 0.0835, 0.086, 0, 0.012], [0.838, 0.0875, 0.0955, 0, 0.006]], { ...cl(WOLLE.dunkel), n: 6, a0: -5 * D, a1: 185 * D, crease: 1.3 }), true); sash(m, le(LEDER.mittel), -1, { kragen: 1 });
      m.on(B.TOR, m => { const P = (t, k) => [0.045 + cos(t) * 0.110 - k * 0.012, 0.590 + sin(t) * 0.135, sin(t + 0.5) * 0.118 + (k - 0.5) * 0.020]; for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) { const p = P(i / 8 * TAU, k), q = P((i + 1) / 8 * TAU, k); m.rod(p[0], p[1], p[2], q[0], q[1], q[2], 0.0100, { ...ROPE, n: 3, cap: '' }); } }, true);
      m.on(B.PEL, m => { m.move(-0.130, 0.44, 0.02); m.rod(0, 0.03, 0, -0.01, -0.09, 0.01, 0.008, { ...IRON, n: 3, cap: '' }); for (const a of [0, TAU / 3, TAU * 2 / 3]) { const x = cos(a), z = sin(a); m.rod(-0.01, -0.09, 0.01, -0.01 + x * 0.036, -0.115, 0.01 + z * 0.036, 0.007, { ...IRON, n: 3, cap: '' }); m.rod(-0.01 + x * 0.036, -0.115, 0.01 + z * 0.036, -0.01 + x * 0.046, -0.072, 0.01 + z * 0.046, 0.007, { ...IRON, r1: 0.001, n: 3, cap: '' }); } }, true);
    } }, { v: 0, h: 0 }); m.on(B.WH, dagger);
  } },
  banner: { s: 1.02, clips: both('Bn', 'jog', TWO), make: m => {
    man(m, { ...surcoat({ coat: [0.265, 0.8], sleeve: KETTE, w: 1.04, beard: 'goat' }), collar: [TEAM(), 1.03, JOCH], hair: 'bob', hat: ['nasal', { c: METALL.stahl }], cape: [TIEF, 0.30, { wide: 74 }], x: m => borte(m, 1.04, [0.265, 0.8]) });
    m.on(B.WP, m => { m.loft([[-0.58, 0.014], [1.36, 0.011]], { ...DARK, n: 6, cap: 'b' }); m.loft([[1.35, 0.018], [1.38, 0.026, 0.008], [1.47, 0, 0]], { ...GOLD, n: 4 }); flagMesh(m, 0.62, 0.40, 0.90); });
  } },
  medic: { s: 0.99, clips: { walk: 'jog' }, tools: { pour: ['flask'] }, make: m => soldat(m, { ...tunic(cl(WOLLE.hell), cl(WOLLE.dunkel)), hood: [TEAM(), false, { r: 1.10 }], hat: ['scarf', { o: cl(LEINEN.hell) }], beard: 'short', sleeve: cl(LEINEN.dunkel, { sl: 0.7 }), apron: [WHITE, 0.17, { bib: 1, wide: 64 }], coat: [0.290, 0.7], bootH: 0.17, x: m => {
    sash(m, le(LEDER.hell), 1, { kragen: 1, vor: 0.014 }); m.on(B.PEL, m => { m.move(0.140, 0.40, 0.0); m.box(0, -0.065, 0, 0.060, 0.115, 0.125, le(LEDER.roh)); m.box(0.002, 0.030, 0, 0.066, 0.030, 0.131, le(LEDER.hell)); }, true);
  } }, { v: 0, h: 0 }) },
  // Burgherr: Krone, Hermelin, langer Umhang in Herrschaftsfarbe, Schwert in der Scheide
  lord: { s: 1.09, clips: { idle: 'idleN', walk: 'walkN' }, tools: { drink: ['goblet'] }, make: m => {
    man(m, { an: 5, top: TEAM(), sleeve: cl(WOLLE.ruß), wide: 0.4, w: 1.08, arm: 1.08, short: 1, coatC: TEAM(), coat: [0.185, 0.85, { n: 9, ...hemline(GOLD) }], cuff: GOLD, hose: cl(WOLLE.ruß), boot: le(LEDER.mittel), bootH: 0.20, cape: [TIEF, 0.060, { wide: 88, k: 1.08, trim: fur(PELZ.hermelin) }], collar: [fur(PELZ.hermelin), 1.10], beard: 'full', hair: 'bob', belt: GOLD, x: m => {
      chain(m, 4); crown(m); m.on(B.TOR, m => { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2; m.push(); m.move(cos(a) * 0.166, 0.672, sin(a) * 0.119); m.rotY(PI / 2 - a); m.rotX(-0.35); m.quad(vec(-0.004, -0.014, 0), vec(0.004, -0.014, 0), vec(0.004, 0.012, 0), vec(-0.004, 0.012, 0), flat('#1f1a1a')); m.pop(); } }, true);
      m.on(B.TOR, m => { m.move(0.120, 0.470, 0.012); m.rotZ(0.085); m.rotX(PI + 0.32); m.loft([[0.044, 0.011, 0.026], [0.40, 0.009, 0.019], [0.435, 0, 0]], { ...le(LEDER.dunkel), n: 4, paint: i => i ? GOLD : null }); }, true);
    } }); m.on(B.WH, m => swordMesh(m, 0.41, { gold: GOLD }));
  } },

  // ---------- Gesindel (herrenlos) ----------
  bandit: { s: 1.0, clips: both('Ow', 'jog'), make: m => {
    man(m, { ...tunic(cl(WOLLE.kutte), cl(WOLLE.schiefer)), w: 1.05, arm: 1.1, sleeve: cl(LEINEN.dunkel, { sl: 0.5 }), beard: 'full', hat: ['scarf', { o: cl(WAID.hell) }], collar: [fur(PELZ.braun), 0.95], bootH: 0.17, frown: 2, coat: [0.305, 0.7], x: m => { sash(m, le(LEDER.dunkel), 1, { kragen: 1 }); m.on(B.HEAD, m => { m.box(0.027, 0.848, 0.0875, 0.032, 0.026, 0.005, flat('#1f1a1a')); m.rod(0.012, 0.868, 0.090, -0.080, 0.905, 0.047, 0.0035, { ...flat('#1f1a1a'), n: 3, cap: '' }); }, true); m.on(B.TOR, m => m.box(-0.045, 0.545, 0.086, 0.045, 0.045, 0.006, cl(GRUEN.blass)), true); } });
    m.on(B.WH, m => { m.loft([[-0.075, 0.012], [0.10, 0.017], [0.27, 0.031], [0.315, 0.026], [0.325, 0]], { ...wo(HOLZ.dunkel), n: 6, cap: 'b' }); for (const [y, a] of [[0.20, 0.5], [0.24, 2.4], [0.28, 4.2], [0.23, 5.4]]) m.rod(cos(a) * 0.024, y, sin(a) * 0.024, cos(a) * 0.052, y + 0.006, sin(a) * 0.052, 0.007, { ...STEEL, r1: 0.001, n: 3, cap: '' }); });
  } },
  // Leichter Reiter: konischer Nasalhelm, Lederwams, kleiner Rundschild, Wurfspeer und Speerköcher auf leichtem Pferd ohne schwere Decke
  lightcav: { s: 0.98, more: ['destrier'], horseScale: 0.93, horseVar: 2, noTools: 1, ride: 1, clips: { idle: 'idleKn', walk: 'walkKn', carry: 'walkKn', ride: 'rideKn', run: 'rideKn', charge: 'runKn', gallop: 'runKn', slash: 'slashKn', slash2: 'iRitter', smash: 'hRitter', stab: 'stabKn', throw: 'stabKn', fall: 'fallKn', dead: 'deadKn' }, make: m => {
    soldat(m, { top: le(LEDER.mittel), coatC: TEAM(), coat: [0.305, 0.72, { n: 8, fold: 0 }], paint: (i, j) => i === 0 ? TEAM() : i < 3 && j % 2 ? le(LEDER.dunkel) : null, sleeve: cl(WOLLE.schiefer, { sl: 1 }), w: 1.02, arm: 1.04, hose: cl(WOLLE.schiefer), boot: le(LEDER.dunkel), bootH: 0.21, glove: GLOVE, collar: [TEAM(), 1.04], hat: ['nasal', { c: METALL.stahl }], beard: 'short', x: m => {
      m.on(B.HEAD, m => m.loft([[0.752, 0.065, 0.065, 0, 0.002, 0, 0.8], [0.800, 0.089, 0.091, 0, 0], [0.864, 0.0965, 0.1005, 0, -0.003]], { ...KETTE, n: 8, a0: PI / 8, a1: PI / 8 + TAU, paint: (i, j, a) => sin(a) > 0.72 ? false : null }), true);
      // Köcher mit vier Wurfspeeren am Rücken
      m.on(B.TOR, m => { m.move(-0.045, 0.59, -0.122); m.rotZ(-0.28); m.loft([[-0.16, 0.032], [0.06, 0.038]], { ...le(LEDER.dunkel), n: 6, cap: 'b' }); for (const [x, z] of [[-0.015, 0], [0.015, 0.008], [0, -0.015], [0.008, 0.015]]) { m.rod(x, 0.04, z, x * 1.45, 0.35, z * 1.45, 0.006, { ...ASH, n: 3, cap: '' }); m.loft([[0.345, 0.0095, 0.0095, x * 1.45, z * 1.45], [0.415, 0, 0, x * 1.45, z * 1.45]], { ...STEEL, n: 4 }); } }, true);
      sash(m, le(LEDER.dunkel), -1, { kragen: 1 });
    } }, { v: 0, h: 0, saum: 0 });
    m.on(B.WP, m => { spear(-0.34, 0.58, 0.0095, 0.85)(m); wimpel(m, 0.40, 0.54, 0.18); });
    m.on(B.WS, round(0.098));
  } },
  // Hellebardier: Eisenhut, Ringpanzerkragen, Brigantine, lange zweihändige Hellebarde mit Blatt, Spitze und Reißhaken, kein Schild
  halberdier: { s: 1.04, clips: both('Th', 'heavy', { slash: 'slashTh', stab: 'stabPk', smash: 'smashTh', block: 'blockTh' }), make: m => {
    man(m, { top: cl(WOLLE.schiefer), coatC: cl(WOLLE.dunkel), coat: [0.275, 0.68, { n: 8 }], sleeve: cl(WOLLE.grau, { sl: 1 }), w: 1.09, arm: 1.12, hose: cl(WOLLE.schiefer), shin: IRON, boot: le(LEDER.dunkel), bootH: 0.18, glove: GLOVE, collar: [TEAM(), 1.06, JOCH], beard: 'stache', belt: le(LEDER.dunkel), x: m => {
      HATS.kettle(m, { c: METALL.stahl });
      m.on(B.HEAD, m => m.loft([[0.752, 0.065, 0.065, 0, 0.003, 0.5, 0.8], [0.800, 0.089, 0.091, 0, 0.001], [0.878, 0.0965, 0.1005, 0, -0.004]], { ...KETTE, n: 8, a0: PI / 8, a1: PI / 8 + TAU, b2: B.TOR, paint: (i, j, a) => sin(a) > 0.72 ? false : null }), true);
      // Team-Wappenstreifen vorn und hinten + Metallbänder
      drape(m, TEAM(), 0.25, 0.49, 232, 308, { w: 1.09, over: [0.275, 0.68], n: 4 });
      drape(m, TEAM(), 0.25, 0.49, 52, 128, { w: 1.09, over: [0.275, 0.68], n: 4 });
      band(m, 0.515, 0.036, le(LEDER.dunkel), 1.04);
      pads(m, IRON, 0.056);
    } });
    m.on(B.WP, halberd);
  } },
  // Pavesenschütze: Eisenhut, gesteppter Aketon mit Ringkragen, schwere Armbrust und hoher Setzschild (vorn im Stand/Zielen/Laden, auf dem Rücken beim Marsch)
  pavisier: { s: 1.01, tools: PAVESE_TOOLS, clips: { idle: 'idlePv', walk: 'heavyXb', run: 'runXb', gallop: 'runXb', guard: 'guardPv', aim: 'aimPv', shoot: 'xshootPv', xshoot: 'xshootPv', xload: 'xloadPv', parry: 'parryPv', flinch: 'flinchPv' }, make: m => {
    man(m, { ...surcoat({ top: cl(WOLLE.grau), coatC: cl(WOLLE.grau), coat: [0.275, 0.72, { n: 8 }], sleeve: cl(LEINEN.dunkel, { sl: 1 }), hose: cl(WOLLE.schiefer), w: 1.06, beard: 'short' }), collar: [TEAM(), 1.05, JOCH], x: m => {
      HATS.kettle(m, { c: METALL.stahl });
      m.on(B.HEAD, m => m.loft([[0.752, 0.064, 0.064, 0, 0.002, 0.5, 0.8], [0.800, 0.088, 0.090, 0, 0.001], [0.876, 0.096, 0.100, 0, -0.004]], { ...KETTE, n: 8, a0: PI / 8, a1: PI / 8 + TAU, b2: B.TOR, paint: (i, j, a) => sin(a) > 0.72 ? false : null }), true);
      m.on(B.PEL, m => { m.move(0.122, 0.40, 0.02); m.loft([[-0.085, 0.025, 0.032], [0.045, 0.032, 0.040]], { ...le(LEDER.hell), n: 5, cap: 'b' }); m.box(0, 0.045, 0, 0.017, 0.028, 0.054, cl(LEINEN.dunkel)); }, true);
    } });
    xbowMesh(m, B.WP, B.WN, B.WA);
  } },
  poacher: { s: 0.99, clips: both('Bw', 'jog'), make: m => {
    man(m, { an: 5, ...tunic(cl(WOLLE.grau), cl(WOLLE.schiefer)), hat: ['felt', { c: GRUEN.dunkel, r: 0.165, feather: PELZ.hell }], hood: [cl(GRUEN.dunkel), false, { roll: 0 }], beltO: { buckle: 0 }, beard: 'full', hair: 'bob', bootH: 0.20, coat: [0.285, 0.75], sleeve: cl(WOLLE.hell, { sl: 1 }), x: m => {
      quiver(m); m.on(B.PEL, m => { m.move(0.128, 0.45, 0.03); m.rotZ(0.1); m.loft([[-0.17, 0.008, 0.010], [-0.13, 0.026, 0.028], [-0.05, 0.020, 0.024], [0, 0.008, 0.008]], { ...fur(PELZ.hell), n: 5, cap: 'b' }); for (const z of [-0.012, 0.012]) m.rod(0.004, -0.15, z, 0.012, -0.215, z * 1.4, 0.010, { ...fur(PELZ.hell), r1: 0.004, n: 3, cap: '' }); }, true);
    } }); bowMesh(m, B.WL, B.WN, B.WA, { h: 0.36, wood: wo(HOLZ.dunkel) });
  } },
};
export { flagMesh, crown };
