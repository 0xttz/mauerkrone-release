// Pferd: Masse und Gangarten, gerechnet wird in huftier.js. Reine Rechnung ohne three.js, in Node pruefbar (tests/gang.mjs). Das Netz steht in pferd-netz.js, der Koerper wird von tools/rossbau.mjs gebacken.
// Masse: Widerrist 0,78 (144 cm), Rumpf 0,85, Kopf 0,30. Blick nach +z, LINKE Seite bei +x. Zug-, Reitpferd und Streitross teilen Gelenke und Bewegungen, nur Dicken und Zeug sind verschieden.
import { P, BEIN, RUECKEN, huftier } from './huftier.js';
export { P, BEIN, RUECKEN };

// ---------- Ruhelage ----------
// Kette je Bein von oben nach unten [y, z]. Vorn: Schulterblatt, Buggelenk, Ellbogen, Karpalgelenk, Fesselgelenk, Kronrand. Hinten: Huefte, Knie, Sprunggelenk, Fesselgelenk, Kronrand
export const VORN = [[0.690, 0.225], [0.530, 0.382], [0.430, 0.272], [0.250, 0.284], [0.092, 0.272], [0.042, 0.308]], HINTEN = [[0.605, -0.300], [0.465, -0.215], [0.285, -0.370], [0.095, -0.378], [0.042, -0.343]];
export const XV = 0.074, XH = 0.082, HUF = { v: 0.320, h: -0.331, zehe: 0.036, tracht: -0.033 }; // Hufmitte am Boden, Abstand zur Zehenspitze und zu den Trachten
export const FAUST = [0.060, 0.925, 0.125]; // Zuegelhand des Ritters in Ruhe
// Losgelassener Zuegel: diese Abbildung (Zeilen x, y, z je [x, y, z, 1]) schmiegt das ganze Leder an Hals und Widerrist, das Ende liegt vor dem Sattel. Ausgeglichen an den Halsbreiten samt Decke
const LOSE = [[2.047, -0.164, 0.212, 0.001], [-0.014, 0.651, 0.091, 0.200], [0.020, 0.267, 1.028, -0.229]];
// Aufstandsfolge (vl, vr, hl, hr): Phase, in der der Huf aufsetzt. Schritt und Galopp im Viertakt, Trab diagonal
const T = k => k / 24;
export const FOLGE = {
  walk: { gait: 0.94, st: T(15), auf: [T(6), T(18), 0, T(12)], v: { h: 0.055, vor: 0.012, kipp: 0.80, beug: 0.25, roll: 0.60, auf: 1 / 15, ab: 12 / 15 }, h: { h: 0.040, vor: 0.020, kipp: 0.62, roll: 0.50, auf: 1 / 15, ab: 12 / 15 } },
  run: { gait: 1.60, st: T(9), auf: [T(12), 0, 0, T(12)], v: { h: 0.082, vor: 0.028, kipp: 1.05, beug: 0.42, roll: 0.55, auf: 1 / 9, ab: 7 / 9 }, h: { h: 0.085, vor: 0.022, kipp: 0.85, roll: 0.55, auf: 1 / 9, ab: 7 / 9 } },
  gallop: { gait: 2.66, st: T(6), auf: [T(13), T(10), T(2), 0], v: { h: 0.112, vor: 0.020, kipp: 1.20, beug: 0.62, roll: 0.55, zug: 0.32, auf: 1 / 6, ab: 5 / 6 }, h: { h: 0.120, vor: 0.045, kipp: 1.05, roll: 0.55, zug: 0.30, auf: 1 / 6, ab: 5 / 6 } },
};
const LIEGT = [[0.470, 0.075, 0.235, 0.35, 0.30, 1, 0.30], [0.455, 0.040, 0.390, 0.55, 0.45, 1, 0.45], [0.475, 0.070, -0.270, 0.25, 0, 1, 0.30], [0.470, 0.036, -0.390, 0.40, 0, 1, 0.40]]; // Hufe des toten Pferds, x ab Rumpfmitte: links oben haengt, rechts unten liegt auf
const H = huftier({ VORN, HINTEN, XV, XH, HUF, FOLGE, LIEGT, LOSE, MAUL: [0, 0.700, 0.700], FLANKE: [0.150, 0.066], punkte: { [P.BOD]: [0, 0.6272, 0], [P.CHE]: [0, 0.600, 0.10], [P.LEN]: [0, 0.690, -0.160], [P.NEK]: [0, 0.665, 0.285], [P.NK2]: [0, 0.800, 0.415], [P.HED]: [0, 0.935, 0.515], [P.KIE]: [0, 0.875, 0.522], [P.TA1]: [0, 0.700, -0.435], [P.TA2]: [0, 0.560, -0.480], [P.TA3]: [0, 0.370, -0.492], [P.ZUG]: FAUST } });
export const { J, STAND, HMAX, leer, loese, hufbahn, GANG, maul } = H, gelenke = () => J.map(v => v && [...v]);

// Four short steps with matching support phases. Blend the two directions of
// turning, travel and side steps to keep the feet under a horse turning on a small arc
// or giving way sideways in the press.
export const pivotStride = 0.72, shortStride = 0.56, sideStride = 0.42;
const pivotFrames = [];
function bakePivot(turn, travel, across) {
  const horse = { feet: STAND }, count = 32;
  return Array.from({ length: count }, (_, frame) => {
    const pose = leer(horse), out = new Float32Array(J.length * 12);
    STAND.forEach(([x, , z], leg) => {
      const phase = (frame / count + 1 - FOLGE.walk.auf[leg]) % 1;
      const swing = Math.max(0, (phase - FOLGE.walk.st) / (1 - FOLGE.walk.st));
      // Keep rolling with the ground until the hoof has lifted clear.
      const move = Math.max(0, Math.min(1, (swing - 0.09) / 0.82));
      const offset = FOLGE.walk.st / 2 - phase + move * move * (3 - 2 * move);
      const angle = turn * offset;
      const lift = Math.sin(Math.PI * swing) ** 2;
      const c = Math.cos(angle), s = Math.sin(angle);
      // Widen the turning stance so opposite hooves can pass each other.
      const side = turn ? x + Math.sign(x) * 0.025 : x;
      pose.legs[leg] = [c * side + s * z + across * offset, 0.045 * lift, c * z - s * side + travel * offset, 0.23 * lift, 0.14 * lift, 0, 0, angle];
    });
    loese(horse, pose, out);
    return out;
  });
}

export function pivotLegs(phase, out, weights) {
  let first = true;
  for (let d = 0; d < 6; d++) {
    const w = weights[d];
    if (!w) continue;
    const sign = d % 2 ? -1 : 1;
    const frames = pivotFrames[d] ||= bakePivot(d < 2 ? sign * pivotStride : 0, d > 1 && d < 4 ? sign * shortStride : 0, d > 3 ? sign * sideStride : 0);
    const t = (phase - Math.floor(phase)) * frames.length, i = Math.floor(t);
    const a = frames[i], b = frames[(i + 1) % frames.length];
    for (const { b: chain } of BEIN) for (const bone of chain) {
      for (let k = bone * 12; k < bone * 12 + 12; k++) {
        out[k] = (first ? 0 : out[k]) + w * (a[k] + (b[k] - a[k]) * (t - i));
      }
    }
    first = false;
  }
}
