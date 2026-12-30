// Koerper und Kleidung der Menschen aus wiederverwendbaren Stuecken. Alles in Ruhehaltung (Arme haengen), Winkel 90 Grad = vorn.
// Rumpf, Arme, Beine und Hals stehen im neuen Mass (m.neu, gelenke.js), Kopf, Haar, Huete und Kleidung noch am alten Koerper (umrechnen.js zieht sie nach).
import { Vector3 } from '../../../lib/three.webgpu.js';
import { CLS, LAY, lin, TAU } from './mesh.js';
import { B } from './rig.js';
import { hoch } from './umrechnen.js';
import { KRAPP, METALL, PFLANZE } from './farben.js';

const PI = Math.PI, D = PI / 180, cos = Math.cos, sin = Math.sin;
// ---------- Stoffe ----------
export const cl = (hex, o) => ({ c: lin(hex), lay: LAY.CLOTH, us: 0.35, ...o });     // Tuch
export const le = (hex, o) => ({ c: lin(hex), lay: LAY.PLAIN, us: 0.25, ...o });     // Leder, glatt
export const me = (hex = METALL.stahl, o) => ({ c: lin(hex), lay: LAY.METAL, us: 0.3, ...o });
export const wo = (hex = '#8b6a47', o) => ({ c: lin(hex), lay: LAY.TIMBER, us: 0.4, ...o });
export const sw = (hex = PFLANZE.stroh, o) => ({ c: lin(hex), lay: LAY.THATCH, us: 0.25, ...o });
export const mail = (hex = METALL.kette, o) => ({ c: lin(hex), lay: LAY.COBBLE, us: 0.055, ...o }); // Kettengeflecht
export const fur = (hex, o) => ({ c: lin(hex), lay: LAY.LEAF, us: 0.3, ...o });
// Glattes Tuch (Leinenbindung im Stoffstapel, wie die Rossdecke): grober Koeper saehe auf grossen blauen Flaechen nach Arbeitshose aus. Reines Weiss, damit der Farbton des Herrn unverfaelscht ankommt
export const TEAM = o => ({ c: lin('#ffffff'), lay: LAY.PLAIN, us: 0.35, team: 1, ...o });
export const SKIN = { c: [1, 1, 1], cls: CLS.SKIN, lay: LAY.PLAIN, us: 0.4 };
export const HAIR = { c: [1, 1, 1], cls: CLS.HAIR, lay: LAY.THATCH, us: 0.3 };
export const VAR = o => ({ c: [1, 1, 1], cls: CLS.CLOTH, lay: LAY.CLOTH, us: 0.35, ...o }), VAR2 = o => ({ c: [1, 1, 1], cls: CLS.CLOTH2, lay: LAY.CLOTH, us: 0.35, ...o });
export const shade = (o, k) => ({ ...o, c: o.c.map(v => v * k) });
const front = (a, w) => Math.abs(((a - PI / 2 + 3 * PI) % TAU) - PI) < w * D; // liegt der Winkel hoechstens w Grad neben vorn?

// ---------- Gewichte ----------
// Rockecken: benachbarte Eckknochen ueberblenden; unter dem Knie uebernehmen die Saumknochen
const CORN = [[B.SFL, B.SFR], [B.SFR, B.SBR], [B.SBR, B.SBL], [B.SBL, B.SFL]];
export const skirtSkin = (i, a, p) => { if (p.y < 0.2) return [B.RBL, B.RBR, 0.5 - 0.5 * cos(a)]; const k = (((a / D - 45) % 360) + 360) % 360, q = Math.floor(k / 90); return [CORN[q][0], CORN[q][1], k / 90 - q]; };
const armW = y => y < 0.558 ? 1 : y > 0.628 ? 0 : 0.5;

// ---------- Rumpf ----------
// s: { top: Stoff, w: Breite 1, fat: 0..1, bust: 0..1, n }
// Kragen und Gugel decken die Schultern zu: darunter entfaellt der Rumpf
const shawl = s => !!(s.hood || s.collar && (s.collar[1] ?? 1) >= 0.95 && !s.collar[2]?.y);
export function torso(m, s) {
  const w = s.w || 1, f = 0.9 * (s.fat || 0), b = s.bust || 0, z = 0.012 * f;
  m.neu(m => m.on(B.TOR, m => m.loft([[0.5125, 0.099 * w + 0.030 * f, 0.071 + 0.035 * f, 0, z * 1.4, 1, 0.8], [0.575, 0.087 * w + 0.036 * f, 0.065 + 0.045 * f, 0, z * 1.8, 0.5, 0.92], [0.630, 0.086 * w + 0.026 * f, 0.064 + 0.036 * f, 0, z * 1.4, 0, 0.96], [0.692, 0.096 * w + 0.006 * f, 0.070 + 0.013 * b + 0.01 * f, 0, 0.003 + 0.010 * b, 0], [0.752, 0.117 * w, 0.057, 0, -0.004, 0], [0.774, 0.099 * w, 0.045, 0, -0.005, 0], [0.797, 0.041, 0.039, 0, -0.005, 0, 0.8]].slice(0, shawl(s) ? 5 : 7), { ...s.top, n: s.n || 8, a0: PI / 8, a1: PI / 8 + TAU, e: 0.9, b2: B.PEL, paint: s.paint }), true));
}
export function arms(m, s) {
  const k = s.arm || 1, sl = s.sleeve || s.top, len = sl.sl ?? s.sl ?? 1; // 1 = bis zum Handgelenk, 0.6 = Ellbogen, 0.3 = kurz, 0 = nackt
  m.neu(m => { for (const [sd, U, F] of [[1, B.UAL, B.FAL], [-1, B.UAR, B.FAR]]) m.on(U, m => {
    const x = sd * (0.112 + 0.045 * ((s.w || 1) - 1)), wide = s.wide || 0, o = typeof sl === 'function' ? sl(sd) : sl, bare = s.under || SKIN, y0 = 0.755 - 0.31 * len, low = shawl(s) ? 0.008 : 0; // unter Kragen und Gugel sitzt die Schulterkappe tiefer
    const R = [[0.448, 0.0150, 0.0180, 0], [0.515, 0.0225, 0.0250, 0], [0.592, 0.0210, 0.0225, 0], [0.700, 0.0255, 0.0290, 0.002], [0.737, 0.0270, 0.0310, 0.004], [0.758 - low, 0.0215, 0.0250, 0.009], [0.770 - low, 0, 0, 0.014]];
    m.loft(R.map(([y, a, b, in_]) => { const g = a && len > 0 && y >= y0 - 0.02 ? 0.004 + wide * Math.max(0, 1 - (y - 0.448) / 0.17) * 0.042 : 0; return [y, a * k + g, b * k + g, x - sd * in_, 0, armW(y), y > 0.69 && y < 0.71 ? 0.9 : 1]; }), { ...o, n: s.an || 6, b2: F, paint: (i, j, a, y) => y < y0 ? bare : o });
    if (s.cuff && len > 0.9) m.loft([[0.446, 0.0205 * k + wide * 0.046, 0.0235 * k + wide * 0.046, x, 0, 1], [0.474, 0.0235 * k + wide * 0.041, 0.0265 * k + wide * 0.041, x, 0, 1]], { ...s.cuff, n: 6, b2: F });
    m.loft([[0.384, 0, 0, x, 0.002, 1], [0.389, 0.0125 * k, 0.0170 * k, x, 0.004, 1], [0.409, 0.0180 * k, 0.0255 * k, x, 0.004, 1], [0.432, 0.0155 * k, 0.0210 * k, x, 0.002, 1], [0.452, 0.0140 * k, 0.0165 * k, x, 0, 1]], { ...(s.glove || SKIN), n: 6, b2: F, ao: 0.95 }); // Faust
  }, true); });
}
export function legs(m, s) {
  const k = s.leg || 1, hose = s.hose || VAR2(), bt = s.boot || le('#4c3524'), h = s.bootH === 0 ? 0 : hoch(s.bootH ?? 0.13);
  m.neu(m => { for (const [sd, T, S, F] of [[1, B.THL, B.SHL, B.FTL], [-1, B.THR, B.SHR, B.FTR]]) {
    const o = typeof hose === 'function' ? hose(sd) : hose, x = sd * 0.050, low = s.barefoot ? SKIN : bt, shin = s.shin || o;
    m.on(T, m => m.loft((s.short ? r => r.slice(0, 5) : r => r)([[0.044, 0.0215 * k, 0.0245 * k, x, -0.002, 1, 0.75], [Math.min(0.140, h || 0.140), 0.0275 * k, 0.0310 * k, x, -0.005, 1, 0.85], [0.212, 0.0325 * k, 0.0360 * k, x, -0.007, 1, 0.9], [0.275, 0.0320 * k, 0.0345 * k, x, 0.003, 0.5, 0.95], [0.375, 0.0405 * k, 0.0440 * k, x, 0.003, 0, 0.9], [0.500, 0.0470 * k, 0.0540 * k, x * 0.93, 0, 0, 0.6]]).map(r => (h > 0.02 && r[0] <= h + 0.005 ? (r[1] += 0.004, r[2] += 0.004) : 0, r)), { ...o, n: s.ln || 6, a0: PI / 2, a1: PI / 2 + TAU, b2: S, paint: (i, j, a, y) => y < h ? low : y < 0.275 ? shin : o }), true);
    m.on(F, m => { m.move(0, -0.045, 0); m.rotX(PI / 2); m.loft([[-0.036, 0.0200, 0.0210, 0, -0.022], [0.012, 0.0245, 0.0250, 0, -0.025], [0.058, 0.0285, 0.0180, sd * 0.002, -0.0180], [0.106, 0.0140, 0.0085, sd * 0.004, -0.0095]], { ...(s.shoe || low), n: 6, a0: -PI / 2, a1: PI * 1.5, cap: 'tb', e: 0.85, ao: 0.8 }); });
  } });
}
// ---------- Kopf ----------
export function head(m, s) {
  const k = s.face || 1, blush = { ...SKIN, c: [1, 0.86, 0.82] }, wear = s.skin || SKIN;
  m.on(B.HEAD, m => {
    m.neu(m => m.on(B.HEAD, m => m.loft([[0.768, 0.038, 0.040, 0, -0.012, 1, 0.7], [0.800, 0.031, 0.033, 0, -0.008, 0.5, 0.75], [0.832, 0.030, 0.034, 0, -0.004, 0, 0.75]], { ...wear, n: 8, b2: B.TOR }), true));
    if (s.mask === 2) return; // Vollhelm: darunter ist nichts zu sehen
    m.loft([[0.752, 0, 0, 0, 0.018, 0, 0.8], [0.757, 0.036 * k, 0.036, 0, 0.018, 0, 0.8], [0.785, 0.064 * k, 0.066, 0, 0.012, 0, 0.95], [0.832, 0.083 * k, 0.087, 0, 0.004], [0.878, 0.086 * k, 0.091, 0, -0.002], [0.920, 0.072, 0.077, 0, -0.006], [0.943, 0.042, 0.046, 0, -0.008], [0.950, 0, 0, 0, -0.008]].slice(0, s.cover || s.hair && s.hair !== 'ring' && s.hair !== 'tonsure' ? 6 : 8), { ...SKIN, n: 8, a0: PI / 8, a1: PI / 8 + TAU, crease: 1.2 });
    if (s.mask) return; const z = 0.0855, dark = { c: lin('#241a16'), lay: LAY.PLAIN, ao: 1 }, q = (x, y, w, h, o, t = 0, zz = z) => m.quad(vec(x - w / 2, y - h / 2 - t, zz), vec(x + w / 2, y - h / 2 + t, zz), vec(x + w / 2, y + h / 2 + t, zz), vec(x - w / 2, y + h / 2 - t, zz), o);
    for (const e of [-1, 1]) { q(e * 0.0300, 0.853, 0.0190, 0.0078, dark, 0, z + 0.001); if (s.brow !== 0) q(e * 0.0305, 0.8680, 0.031, 0.0070, s.hairC || HAIR, e * -0.002 * (s.frown || 0), z + 0.0035); }
    const nw = 0.011 * (s.nose || 1), nz = z + 0.022 * (s.nose || 1), t = vec(0, 0.866, z - 0.002), a = vec(-nw, 0.829, z - 0.003), b = vec(nw, 0.829, z - 0.003), p = vec(0, 0.834, nz); m.tri3(a, p, t, blush); m.tri3(p, b, t, blush); m.tri3(a, b, p, shade(blush, 0.8));
    if (s.mouth !== 0) q(0, 0.7975, 0.028, 0.0065, { c: lin('#8d4a3c'), lay: LAY.PLAIN }, 0, 0.0835);
    if (s.ears) for (const e of [-1, 1]) m.box(e * 0.086, 0.832, -0.004, 0.014, 0.034, 0.022, { ...blush, skip: '' });
  }, true);
  if (s.hair) hair(m, s.hair, s); if (s.beard) beard(m, s.beard, s.hairC);
}
export const vec = (x, y, z) => new Vector3(x, y, z);
const RH = { n: 8, a0: PI / 8, a1: PI / 8 + TAU };
// Haarschnitte: short, bob, long, bun, braids, ring (Kranz), tonsure, wild
export function hair(m, kind, s = {}) {
  const H = s.hairC || HAIR, sh = shade(H, 0.8);
  m.on(B.HEAD, m => {
    const top = [[0.885, 0.0945, 0.0985, 0, -0.004], [0.926, 0.079, 0.084, 0, -0.008], [0.951, 0.046, 0.051, 0, -0.010], [0.961, 0, 0, 0, -0.010]].slice(0, s.cover ? 1 : 4);
    if (kind === 'tonsure' || kind === 'ring') { const y = kind === 'ring' ? 0.878 : 0.906; m.loft([[0.795, 0.080, 0.080, 0, -0.008, 0, 0.8], [0.835, 0.0945, 0.0985, 0, -0.004], [y, 0.096, 0.100, 0, -0.006], [y + 0.013, 0.083, 0.087, 0, -0.008]], { ...H, ...RH, paint: (i, j, a) => i === 0 ? (front(a, 72) ? false : sh) : kind === 'ring' ? (front(a, 72) ? false : null) : front(a, 30) && i === 1 ? false : null }); return; }
    const low = kind === 'short' || kind === 'bun' || kind === 'braids' ? 0.79 : 0.755, w = kind === 'short' ? 0 : 0.004;
    m.loft([[low, kind === 'short' ? 0.079 : 0.074, 0.078, 0, -0.012, 0, 0.75], [0.835, 0.0935 + w, 0.097, 0, -0.004, 0, 0.95], ...top], { ...H, ...RH, inner: i => i < 2, wave: kind === 'wild' ? (a, i) => 1 + 0.10 * sin(a * 5 + i * 2) : null, paint: (i, j, a) => i < 2 && front(a, 66) ? false : i === 0 ? sh : null });
    if (kind === 'long') m.loft([[0.60, 0.050, 0.020, 0, -0.105, 0.9, 0.7], [0.68, 0.078, 0.032, 0, -0.088, 0.7, 0.8], [0.76, 0.086, 0.050, 0, -0.055, 0.2, 0.9], [0.84, 0.080, 0.050, 0, -0.050, 0]], { ...H, n: 7, b2: B.TOR, cap: 'b' });
    if (kind === 'bun') m.ball(0, 0.868, -0.112, 0.040, 0.036, 0.034, { ...sh, n: 6, nv: 4 });
    if (kind === 'braids') for (const e of [-1, 1]) { m.loft([[0.575, 0, 0, e * 0.082, 0.052, 1], [0.590, 0.014, 0.014, e * 0.082, 0.052, 1], [0.606, 0.010, 0.010, e * 0.082, 0.050, 1], [0.66, 0.019, 0.019, e * 0.088, 0.036, 0.8], [0.74, 0.020, 0.020, e * 0.088, 0.010, 0.3], [0.81, 0.016, 0.020, e * 0.086, -0.004, 0]], { ...H, n: 5, b2: B.TOR, paint: i => i === 2 ? cl(KRAPP.blass) : null }); }
  }, true);
}
// Baerte: short, full, long, stache, goat. Kinn und Wangen sind bedeckt, ueber dem offenen Mund liegt der Schnurrbart
export function beard(m, kind, H) {
  H = H || HAIR; const dk = shade(H, 0.82); m.on(B.HEAD, m => {
    if (kind !== 'short' && kind !== 'goat') for (const e of [-1, 1]) { const a = vec(0, 0.824, 0.1005), b = vec(0, 0.808, 0.0985), c = vec(e * 0.040, 0.802, 0.080), d = vec(e * 0.030, 0.818, 0.0895); if (e > 0) { m.tri3(b, c, d, H); m.tri3(b, d, a, H); } else { m.tri3(c, b, d, H); m.tri3(d, b, a, H); } }
    if (kind === 'stache') return; const L = { short: 0.750, full: 0.728, long: 0.665, goat: 0.722 }[kind], g = kind === 'goat', w = g ? 40 : 104, tip = kind === 'short' ? 0.040 : kind === 'full' ? 0.034 : 0.014;
    m.loft([[L, tip, tip * 0.75, 0, 0.050, 0, 0.8], [Math.max(L + 0.022, 0.756), kind === 'short' ? 0.050 : 0.056, 0.050, 0, 0.030], [0.784, 0.0715, 0.0745, 0, 0.0125], [0.812, 0.0835, 0.0865, 0, 0.0065]], { ...H, ...RH, crease: 1.5, paint: (i, j, a) => i === 0 ? dk : !front(a, w) ? false : i === 2 && front(a, g ? 90 : 46) ? false : null, cap: 'b', capO: dk });
  }, true);
}

// ---------- Rock, Schuerze, Guertel ----------
// hem: Saumhoehe (0.27 = Knie, 0.05 = Boden), flare: Weite. Schuerzen und Baender liegen auf derselben eckigen Flaeche (chord), damit nichts durchscheint
const skirtR = (y, f, w, flare) => { const t = Math.max(0, (0.50 - y) / 0.45); return [0.092 * (0.4 + 0.6 * w) + 0.036 * f + (0.075 + 0.035 * Math.min(1, t)) * t ** 0.8 * flare, 0.075 + 0.045 * f + (0.080 + 0.035 * Math.min(1, t)) * t ** 0.8 * flare]; };
const rowsOf = hem => hem < 0.12 ? [hem, 0.135, 0.255, 0.38, 0.505] : hem < 0.2 ? [hem, 0.255, 0.38, 0.505] : [hem, (hem + 0.505) / 2, 0.505];
const foldAt = (hem, fold, a, y) => fold === 0 ? 1 : 1 + Math.max(0, Math.min(1, (0.505 - y) / (0.505 - hem))) * 0.045 * (fold || 1) * sin(a * 5 + 0.6);
const SK0 = PI / 10; // Anfangswinkel aller Roecke
export function skirt(m, o, hem = 0.27, flare = 1, s = {}) {
  const f = s.fat || 0, w = s.w || 1, ys = rowsOf(hem);
  m.on(B.PEL, m => m.loft(ys.map((y, i) => { const [a, b] = skirtR(y, f, w, flare); return [y, a, b, 0, 0.018 * f, 0, i === 0 ? 0.86 : i === ys.length - 1 ? 0.85 : 1]; }), { ...o, n: s.n || 10, a0: SK0, a1: SK0 + TAU, skin: skirtSkin, inner: i => i === 0, thick: 0.004, wave: (a, i) => foldAt(hem, s.fold, a, ys[i]), paint: s.paint }), true);
}
// Stoffbahn auf dem Rock von Hoehe y0 bis y1, Winkel a0..a1 in Grad. s.over = [Saum, Weite, Falten, Ecken] des Rocks darunter
export function drape(m, o, y0, y1, a0, a1, s = {}) {
  const f = s.fat || 0, w = s.w || 1, out = s.out ?? 0.007, [oh, fl, fo, on = 10] = s.over || [0.3, 0.62, 0], R = rowsOf(oh), ys = [y0, ...R.filter(y => y > y0 + 0.02 && y < y1 - 0.02), y1];
  const rad = y => { const q = Math.max(y, oh); let i = 0; while (i < R.length - 2 && q > R[i + 1]) i++; const k = Math.min(1, (q - R[i]) / (R[i + 1] - R[i])), u = skirtR(R[i], f, w, fl), v = skirtR(R[i + 1], f, w, fl); return [u[0] + (v[0] - u[0]) * k + out, u[1] + (v[1] - u[1]) * k + out]; };
  const chord = (a, y) => { const st = TAU / on, j = Math.floor((a - SK0) / st + 1e-6), A = SK0 + j * st, E = A + st, q = Math.max(y, oh), r0 = foldAt(oh, fo, A, q), r1 = foldAt(oh, fo, E, q), x0 = r0 * cos(A), z0 = r0 * sin(A), x1 = r1 * cos(E), z1 = r1 * sin(E); return (x0 * z1 - z0 * x1) / (cos(a) * (z1 - z0) - sin(a) * (x1 - x0)); };
  m.on(B.PEL, m => m.loft(ys.map((y, i) => { const [a, b] = rad(y); return [y, a, b, 0, 0.018 * f, 0, i ? 1 : 0.9]; }), { ...o, n: s.n || 6, a0: a0 * D, a1: a1 * D, skin: skirtSkin, inner: i => i === 0 && s.inner !== 0, thick: 0.003, wave: (a, i) => chord(a, ys[i]), paint: s.paint }), true);
}
export function apron(m, o, hem = 0.24, s = {}) {
  const f = s.fat || 0, z = 0.018 * f, W = s.wide || 58, band = s.band || shade(o, 0.8); drape(m, o, hem, 0.505, 90 - W, 90 + W, s);
  if (s.bib) m.on(B.TOR, m => { m.loft([[0.500, 0.100 + 0.036 * f, 0.087 + 0.046 * f, 0, z * 1.2, 0.5], [0.565, 0.109 + 0.026 * f, 0.093 + 0.036 * f, 0, z * 1.1], [0.635, 0.124, 0.098 + 0.012 * (s.bust || 0) + 0.01 * f, 0, 0.004 + 0.014 * (s.bust || 0)], [0.668, 0.126, 0.093, 0, 0.002]], { ...o, n: 3, a0: 52 * D, a1: 128 * D, b2: B.PEL }); if (s.strap !== 0) for (const e of [-1, 1]) { m.rod(e * 0.062, 0.660, 0.095, e * 0.060, 0.700, 0.080, 0.0075, { ...band, n: 3, cap: '' }); m.rod(e * 0.060, 0.698, 0.081, e * 0.048, 0.740, 0.024, 0.0075, { ...band, n: 3, cap: '' }); } }, true);
  m.on(B.TOR, m => m.loft([[0.492, 0.108 + 0.038 * f, 0.092 + 0.048 * f, 0, z * 1.2, 0.5], [0.511, 0.107 + 0.037 * f, 0.091 + 0.047 * f, 0, z * 1.2, 0.45]], { ...band, n: 8, a0: PI / 8, a1: PI / 8 + TAU, b2: B.PEL }), true);
}
export function belt(m, o = le('#5a3b22'), s = {}) {
  const f = s.fat || 0, z = 0.021 * f, y = s.y ?? 0.488; m.on(B.TOR, m => { m.loft([[y, 0.111 + 0.038 * f, 0.091 + 0.047 * f, 0, z, 0.55], [y + 0.023, 0.1095 + 0.037 * f, 0.090 + 0.046 * f, 0, z, 0.45]], { ...o, n: 8, a0: PI / 8, a1: PI / 8 + TAU, b2: B.PEL, w: 0.5 }); if (s.buckle !== 0) m.box(0, y + 0.001, 0.0935 + 0.047 * f + z, 0.022, 0.021, 0.006, { ...me(METALL.messing), b2: B.PEL, w: 0.5 }); }, true);
}
// ---------- Umhaenge, Kragen, Gugel ----------
export function cape(m, o, hem = 0.18, s = {}) {
  const W = s.wide || 86, k = s.k || 1, ys = [hem, 0.44, 0.58, 0.69, 0.717], R = [[0.185, 0.155], [0.150, 0.118], [0.142, 0.100], [0.132, 0.084], [0.074, 0.052]]; if (s.trim) { ys.splice(1, 0, hem + 0.055); R.splice(1, 0, [0.179, 0.149]); }
  m.on(B.CP1, m => m.loft(ys.map((y, i) => [y, R[i][0] * k, R[i][1] * k, 0, -0.012, 0, i === 0 ? 0.88 : 1]), { ...o, n: 6, a0: (270 - W) * D, a1: (270 + W) * D, inner: i => ys[i] < 0.5, thick: 0.007, wave: (a, i) => 1 + (0.72 - ys[i]) * 0.085 * sin(a * 9), skin: (i, a, p) => p.y > 0.66 ? [B.CP1, B.TOR, Math.min(1, (p.y - 0.60) / 0.12)] : [B.CP1, B.CP2, Math.max(0, Math.min(1, (0.52 - p.y) / 0.16))], paint: s.trim ? i => i === 0 ? s.trim : null : s.paint }), true);
}
export function collar(m, o, r = 1, s = {}) { const q = s.back || 0; m.on(B.TOR, m => m.loft([[s.y ?? 0.640, 0.158 * r + q * 0.4, 0.112 * r + q, 0, -0.004 - q, 0, 0.9], [0.692, 0.142 * r, 0.096 * r + q * 0.6, 0, -0.004 - q * 0.6], [0.728, 0.082, 0.062, 0, -0.002], [0.752, 0.052, 0.050, 0, 0.002, 0, 0.75]], { ...o, n: 8, a0: PI / 8, a1: PI / 8 + TAU, paint: s.paint }), true); }
export function hood(m, o, up = true, s = {}) { // Gugel: aufgesetzt oder als Kragen im Nacken
  if (s.collar !== 0) collar(m, o, s.r || 1, s); const sh = shade(o, 0.55);
  if (!up) { m.on(B.TOR, m => { if (s.roll !== 0) m.loft([[0.722, 0.066, 0.060, 0, -0.012, 0, 0.8], [0.744, 0.075, 0.073, 0, -0.018], [0.764, 0.052, 0.052, 0, -0.014, 0, 0.8]], { ...o, n: 8 }); m.loft([[0.640, 0, 0, 0, -0.108], [0.680, 0.040, 0.024, 0, -0.104], [0.750, 0.048, 0.034, 0, -0.062]], { ...o, n: 6, a0: PI * 0.92, a1: PI * 2.08 }); }, true); return; }
  m.on(B.HEAD, m => {
    m.loft([[0.748, 0.062, 0.062, 0, -0.006, 0.5, 0.75], [0.790, 0.086, 0.088, 0, -0.008, 0, 0.9], [0.840, 0.100, 0.106, 0, -0.008], [0.890, 0.101, 0.110, 0, -0.012], [0.934, 0.082, 0.094, 0, -0.020], [0.962, 0.044, 0.058, 0, -0.034], [0.970, 0, 0, 0, -0.045]], { ...o, ...RH, b2: B.TOR, inner: i => i === 1 || i === 2, thick: 0.010, crease: 1.2, paint: (i, j, a) => i > 0 && i < 3 && front(a, 62) ? false : null });
    if (s.tail) m.loft([[-0.18 * s.tail, 0, 0, 0, 0.045], [-0.15 * s.tail, 0.012, 0.012, 0, 0.040], [-0.06, 0.018, 0.018, 0, 0.012], [0.02, 0.034, 0.034, 0, 0]].map(r => [r[0] + 0.935, r[1], r[2], 0, -0.112 - r[4]]), { ...o, n: 5 });
    if (s.point) m.loft([[0.945, 0.042, 0.052, 0, -0.030], [0.985, 0.024, 0.030, 0, -0.052], [1.018, 0, 0, 0, -0.080]], { ...o, n: 6 });
  }, true);
}

// ---------- Huete ----------
const onHead = (m, tilt, fn) => m.on(B.HEAD, m => { m.move(0, 0.165, -0.008); m.rotX(tilt[0]); m.rotZ(tilt[1] || 0); fn(m); });
export const HATS = {
  straw: (m, o = {}) => onHead(m, [-0.10, 0.03], m => { const r = o.r || 0.205; m.loft([[0.004, 0.088], [-0.020, r], [-0.013, r], [0.004, r * 0.72], [0.012, 0.099], [0.052, 0.088], [0.078, 0.066], [0.086, 0]], { ...sw(o.c || '#e2c26c'), n: 11, crease: 0.8, ao: p => p.y < -0.004 ? 0.7 : 1 }); m.loft([[0.012, 0.1005], [0.032, 0.0955]], { ...(o.band || cl('#a8452f')), n: 11 }); }),
  felt: (m, o = {}) => onHead(m, [-0.12, 0.06], m => { const r = o.r || 0.150, c = o.o || cl(o.c || '#6b5a45'); m.loft([[-0.004, 0.090], [-0.006, r], [0.006, r * 1.02], [0.010, 0.100], [0.050, 0.090], [0.088, 0.058], [0.098, 0]], { ...c, n: 9, crease: 0.8 }); if (o.band) m.loft([[0.008, 0.1025], [0.026, 0.098]], { ...o.band, n: 9 }); if (o.feather) feather(m, o.feather); }),
  cap: (m, o = {}) => onHead(m, [-0.10, 0.05], m => { const c = o.o || cl(o.c || '#7a4a35'); m.loft([[-0.022, 0.097, 0.101], [-0.012, 0.108, 0.112], [0.012, 0.106, 0.110], [0.018, 0.096, 0.100], [0.052, 0.080, 0.084], [0.072, 0.040, 0.044], [0.076, 0, 0]], { ...c, n: 8, crease: 0.9, paint: o.band ? i => i < 3 ? o.band : null : null }); if (o.feather) feather(m, o.feather); }),
  coif: (m, o = {}) => m.on(B.HEAD, m => { const c = o.o || cl(o.c || '#ece4d2'); m.loft([[0.768, 0.070, 0.072, 0, -0.004, 0, 0.85], [0.800, 0.084, 0.086, 0, -0.004, 0, 0.95], [0.840, 0.0955, 0.0995, 0, -0.004], [0.885, 0.0965, 0.1005, 0, -0.004], [0.927, 0.080, 0.086, 0, -0.008], [0.953, 0.047, 0.052, 0, -0.010], [0.963, 0, 0, 0, -0.010]], { ...c, ...RH, crease: 1.2, paint: (i, j, a) => i < 3 && front(a, 66) ? false : null }); m.loft([[0.746, 0.040, 0.046, 0, 0.012], [0.758, 0.052, 0.054, 0, 0.012], [0.772, 0.066, 0.068, 0, 0.004]], { ...c, ...RH }); }, true),
  scarf: (m, o = {}) => m.on(B.HEAD, m => { const c = o.o || cl(o.c || '#d9d2c0'); m.loft([[0.800, 0.082, 0.086, 0, -0.012, 0, 0.8], [0.838, 0.0965, 0.101, 0, -0.006, 0, 0.95], [0.884, 0.098, 0.1025, 0, -0.005], [0.930, 0.082, 0.088, 0, -0.010], [0.957, 0.047, 0.053, 0, -0.013], [0.966, 0, 0, 0, -0.013]], { ...c, ...RH, crease: 1.2, paint: (i, j, a) => i < 2 && front(a, i ? 66 : 82) ? false : null }); m.ball(0, 0.812, -0.112, 0.024, 0.018, 0.018, { ...c, n: 5, nv: 3 }); for (const e of [-1, 1]) m.poly([[e * 0.004, 0.806, -0.118], [e * 0.040, 0.735, -0.116], [e * 0.012, 0.728, -0.122]].map(p => e > 0 ? p : p), { ...shade(c, 0.85), sway: 0.15 }); }, true),
  baker: (m, o = {}) => onHead(m, [-0.12, 0.08], m => { const c = o.o || cl('#f7f3ea'); m.loft([[-0.018, 0.097, 0.101], [0.022, 0.098, 0.102], [0.034, 0.122, 0.126], [0.066, 0.132, 0.134], [0.094, 0.104, 0.106], [0.104, 0.050, 0.052], [0.105, 0, 0]], { ...c, n: 10, crease: 0.9, wave: (a, i) => i > 1 ? 1 + 0.05 * sin(a * 5) : 1, paint: i => i === 0 ? shade(c, 0.86) : null }); }),
  kettle: (m, o = {}) => onHead(m, [-0.06, 0], m => m.loft([[-0.004, 0.096, 0.100], [-0.030, 0.151, 0.156], [-0.020, 0.153, 0.158], [0.008, 0.106, 0.110], [0.058, 0.090, 0.094], [0.094, 0, 0]], { ...me(o.c || '#a3a9b3'), n: 10, crease: 0.8, paint: i => i === 0 ? shade(me('#a3a9b3'), 0.4) : null })),
  nasal: (m, o = {}) => m.on(B.HEAD, m => { const c = me(o.c || '#a3a9b3'); m.loft([[0.862, 0.098, 0.103, 0, -0.004], [0.880, 0.099, 0.104, 0, -0.004], [0.930, 0.082, 0.087, 0, -0.006], [0.975, 0.040, 0.043, 0, -0.008], [1.000, 0, 0, 0, -0.008]], { ...c, ...RH, crease: 1.0, paint: i => i === 0 ? me(METALL.eisen) : null }); m.box(0, 0.818, 0.103, 0.018, 0.060, 0.008, { ...c, skip: '' }); }, true),
  mailhood: m => m.on(B.HEAD, m => { m.loft([[0.752, 0.064, 0.064, 0, 0.004, 0.5, 0.8], [0.790, 0.083, 0.085, 0, 0.002, 0, 0.9], [0.838, 0.0955, 0.0995, 0, -0.002], [0.885, 0.0965, 0.1005, 0, -0.004], [0.927, 0.080, 0.086, 0, -0.008], [0.953, 0.047, 0.052, 0, -0.010], [0.962, 0, 0, 0, -0.010]], { ...mail(), ...RH, b2: B.TOR, crease: 1.2, paint: (i, j, a) => (i === 1 || i === 2) && front(a, 50) ? false : null }); }, true),
  great: (m, o = {}) => m.on(B.HEAD, m => {
    const c = me(o.c || '#a9afb9'), g = me(METALL.eisen), d = { c: lin('#15130f'), lay: LAY.PLAIN }; m.loft([[0.748, 0.090, 0.096, 0, 0.004], [0.858, 0.099, 0.106, 0, 0.002], [0.876, 0.100, 0.107, 0, 0.002], [0.955, 0.084, 0.090, 0, -0.002], [0.964, 0.074, 0.079, 0, -0.002]], { ...c, n: 10, a0: PI / 10, a1: PI / 10 + TAU, crease: 0.6, cap: 't', paint: i => i === 1 ? g : null });
    for (const [y0, z0, y1, z1] of [[0.762, 0.1045, 0.866, 0.1130], [0.866, 0.1130, 0.955, 0.0925]]) for (const [a, b, c, d2] of [[-0.0065, 0, 0.0065, 0], [-0.0065, -0.007, -0.0065, 0], [0.0065, 0, 0.0065, -0.007]]) m.quad(vec(a, y0, z0 + b), vec(c, y0, z0 + d2), vec(c, y1, z1 + d2), vec(a, y1, z1 + b), g); const slit = (x, y, w, h, t) => { m.push(); m.move(x, y, 0.1075 - Math.abs(x) * 0.30); m.rotY(t); m.quad(vec(-w, -h, 0), vec(w, -h, 0), vec(w, h, 0), vec(-w, h, 0), d); m.pop(); };
    for (const e of [-1, 1]) { slit(e * 0.036, 0.852, 0.024, 0.0065, e * 0.34); for (const y of [0.785, 0.812]) slit(e * 0.030, y, 0.006, 0.0055, e * 0.32); }
  }, true),
};
export function feather(m, c = '#c8452f', x = 0.085, y = 0.02, z = 0.03, L = 0.15) { // Feder an der Hutseite, nach hinten geneigt; zwei Fahnen im Winkel, von allen Seiten sichtbar
  m.push(); m.move(x, y, z); m.rotX(-0.60); m.rotZ(-0.30); m.rotY(0.6); const o = typeof c === 'string' ? cl(c) : c, P = [[0, 0.004], [0.030, L * 0.35], [0.030, L * 0.70], [0, L]];
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const [a, y0] = P[i], [b, y1] = P[i + 1], q = [vec(0, y0, 0), vec(e * a * 0.75, y0 + 0.008, -a * 0.75), vec(e * b * 0.75, y1 + 0.004, -b * 0.75), vec(0, y1, 0)], k = e > 0 ? o : shade(o, 0.8); m.quad(q[0], q[1], q[2], q[3], k); m.quad(q[3], q[2], q[1], q[0], k); }
  m.pop();
}
export { front, D, onHead };

// ---------- ganzer Mensch aus einer Beschreibung ----------
// top Stoff, sleeve Stoff + sl (Aermellaenge 0..1), under Unterarm, hose/shin/boot/bootH, fat, bust, w, coat [Saum, Weite, o], apron [Stoff, Saum, o], belt, hat [Art, o], hood [Stoff, auf, o], cape [Stoff, Saum, o], collar [Stoff, r], vars [fn, fn, fn] = Trachtvarianten, x = Beiwerk
export const over = s => s.coat && [s.coat[0], s.coat[1], s.coat[2]?.fold, s.coat[2]?.n]; // Rockmasse fuer drape und apron
const COVER = { coif: 2, scarf: 2, mailhood: 2, great: 2 }; // verdeckt auch das Haar
export function man(m, s) {
  const up = s.hood && s.hood[1] ? 2 : 0, cover = Math.max(up, s.hat ? COVER[s.hat[0]] || 1 : 0); s = { ...s, cover, hair: cover > 1 ? null : s.hair };
  if (s.headK) m.boneScale = { [B.HEAD]: s.headK }; const f = { fat: s.fat, w: s.w, bust: s.bust };
  torso(m, s); arms(m, s); if (!s.gown) legs(m, s); else legs(m, { ...s, short: 1 }); head(m, s);
  if (s.coat) skirt(m, s.coatC || s.top, s.coat[0], s.coat[1], { ...f, ...s.coat[2] }); if (s.apron) apron(m, s.apron[0], s.apron[1], { ...f, over: over(s), strap: shawl(s) ? 0 : 1, ...s.apron[2] }); if (s.belt !== 0) belt(m, s.belt || le('#5a3b22'), { ...f, ...s.beltO });
  const back = s.cape ? { back: 0.014 } : null; if (s.collar) collar(m, s.collar[0], s.collar[1], { ...back, ...s.collar[2] }); if (s.hood) hood(m, s.hood[0], s.hood[1], { ...back, ...s.hood[2] }); if (s.cape) cape(m, s.cape[0], s.cape[1], s.cape[2]); if (s.hat) HATS[s.hat[0]](m, s.hat[1]);
  (s.vars || []).forEach((g, i) => m.only(i, g)); if (s.x) s.x(m);
}
// kleines Beiwerk am Guertel
export const pouch = (m, x = -0.085, z = 0.055, o = le('#7a4a2a')) => m.on(B.PEL, m => { m.move(x, 0.445, z); m.loft([[-0.045, 0, 0], [-0.038, 0.026, 0.018], [-0.005, 0.030, 0.022], [0.026, 0.020, 0.015]], { ...o, n: 6, cap: 't' }); }, true);
export const lantern = (m, bone, x, y, z) => m.on(bone, m => { m.move(x, y, z); const i = me('#6a5a40'); m.box(0, -0.052, 0, 0.044, 0.008, 0.044, i); m.box(0, -0.044, 0, 0.030, 0.048, 0.030, { c: lin('#ffb347'), lay: LAY.EMBER, skip: '' }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.rod(a * 0.018, -0.044, b * 0.018, a * 0.018, 0.004, b * 0.018, 0.0042, { ...i, n: 3, cap: '' }); m.loft([[0.004, 0.034], [0.022, 0.012], [0.030, 0]], { ...i, n: 6 }); }, true);
