// Wolf, Hund, Dackel, Katze und Ratte: ein Bauplan mit Pfoten, je Art nur andere Masse und Gewohnheiten. Gerechnet wird in huftier.js, reine Rechnung ohne three.js. Netze backt tools/tierbau.mjs, geladen werden sie in tier-netz.js.
// Grundform ist der Wolf (Widerrist 0,41 = 75 cm). bein streckt die Laeufe unter Ellbogen und Knie, lang den Rumpf, k die ganze Figur, haupt verschiebt den Kopf [y, z], friss ist BUECK aus huftier.js, kopf und nase strecken Schaedel und Fang.
import { P, BEIN, huftier } from './huftier.js';
import { S, C, K } from './rig.js';
export { P, BEIN };

const T = k => k / 24, { max, sin, PI } = Math, Y0 = 0.225;
const folge = (w, r, g, h) => ({
  walk: { gait: w, st: T(16), auf: [T(6), T(18), 0, T(12)], v: { h: 0.034 * h, vor: 0.004 * h, kipp: 0.80, beug: 0.40, roll: 0.42, auf: 1 / 16, ab: 13 / 16 }, h: { h: 0.028 * h, vor: 0.008 * h, kipp: 0.60, roll: 0.40, auf: 1 / 16, ab: 13 / 16 } },
  run: { gait: r, st: T(10), auf: [T(12), 0, 0, T(12)], v: { h: 0.052 * h, vor: 0.010 * h, kipp: 0.95, beug: 0.50, roll: 0.46, auf: 1 / 10, ab: 8 / 10 }, h: { h: 0.046 * h, vor: 0.008 * h, kipp: 0.78, roll: 0.43, auf: 1 / 10, ab: 8 / 10 } },
  gallop: { gait: g, st: T(6), auf: [T(13), T(10), T(2), 0], v: { h: 0.080 * h, vor: 0.010 * h, kipp: 1.10, beug: 0.60, roll: 0.48, zug: 0.30, auf: 1 / 6, ab: 5 / 6 }, h: { h: 0.072 * h, vor: 0.030 * h, kipp: 0.95, roll: 0.48, zug: 0.28, auf: 1 / 6, ab: 5 / 6 } },
});
// Streckung der Grundform, auch das Backwerkzeug legt seine Formen damit an
export const strecken = ({ bein = 1, lang = 1 }) => ({ Y: y => (y < 0.04 ? y : y < Y0 ? 0.04 + (y - 0.04) * bein : y - (Y0 - 0.04) * (1 - bein)), Z: z => (z > 0.15 ? z + 0.15 * (lang - 1) : z < -0.15 ? z - 0.15 * (lang - 1) : z * lang) });
export const ARTEN = {
  wolf: { k: 1, friss: [0.26, 0.07, 0.44, 0.20], schwanz: [[0.378, -0.205], [0.325, -0.250], [0.262, -0.276]], trage: [0.04, 0.02], hals: 0.16, laut: 'heult', v: 1 },
  hund: { k: 0.82, friss: [0.26, 0.07, 0.44, 0.40], haupt: [0.004, -0.008], kopf: 1.06, nase: 0.88, schwanz: [[0.380, -0.205], [0.335, -0.258], [0.290, -0.300]], trage: [0.55, 0.30], hals: 0, wedelt: 1, v: 1 },
  dackel: { k: 0.55, friss: [0.12, 0.03, 0.22, 0.40], bein: 0.46, lang: 1.30, haupt: [0.006, -0.004], kopf: 1.10, nase: 1.02, schwanz: [[0.380, -0.205], [0.345, -0.262], [0.312, -0.312]], trage: [0.45, 0.20], hals: 0, wedelt: 1 },
  katze: { k: 0.42, friss: [0.18, 0.07, 0.44, 0.40], bein: 0.80, lang: 1.06, haupt: [-0.012, -0.014], kopf: 1.26, nase: 0.40, schwanz: [[0.378, -0.205], [0.330, -0.268], [0.280, -0.330]], trage: [0.60, 0.70], hals: 0.12, schleicht: 1 },
  ratte: { k: 0.17, friss: [0.10, 0.03, 0.20, 0.10], bein: 0.55, lang: 1.05, haupt: [-0.085, 0.004], kopf: 1.20, nase: 0.86, schwanz: [[0.340, -0.205], [0.290, -0.285], [0.262, -0.390]], trage: [0.08, 0.10], hals: 0.34, schleicht: 1 },
};
export function hund(name, k = ARTEN[name].k) {
  const t = ARTEN[name], { Y, Z } = strecken(t), pt = ([y, z]) => [Y(y) * k, Z(z) * k], q = 0.35 + 0.65 * (t.bein ?? 1), m = k * q, lx = (Y(0.30) - 0.085) * k * 1.08, vor = z => (Z(0.128) + z * q) * k, heck = z => (Z(-0.150) + z * q) * k, [hy, hz] = t.haupt || [0, 0], kf = t.kopf ?? 1, nl = 0.050 + 0.070 * (t.nase ?? 1);
  const VORN = [[0.385, 0.128], [0.285, 0.182], [0.225, 0.118], [0.088, 0.131], [0.032, 0.1335], [0.016, 0.148]].map(pt), HINTEN = [[0.338, -0.150], [0.228, -0.100], [0.116, -0.202], [0.032, -0.190], [0.016, -0.176]].map(pt), HUF = { v: Z(0.154) * k, h: Z(-0.170) * k, zehe: 0.022 * k, tracht: -0.016 * k };
  const A = huftier({ VORN, HINTEN, XV: 0.041 * k, XH: 0.043 * k, HUF, FOLGE: folge(0.42 * m, 0.72 * m, 1.36 * m, m), LIEGT: [[lx, 0.040 * k, vor(0.04), 0.35, 0.30, 1, 0.30], [lx * 0.96, 0.016 * k, vor(0.13), 0.55, 0.45, 1, 0.45], [lx, 0.038 * k, heck(0.035), 0.25, 0, 1, 0.30], [lx * 0.97, 0.016 * k, heck(-0.030), 0.40, 0, 1, 0.40]],
    BUECK: t.friss, TRITT: [0.42 * q, 0.50 * q], MAUL: [0, (Y(0.420) + hy + (0.014 - 0.22 * nl - 0.0195) * kf) * k, (Z(0.268) + hz + (0.004 + 0.9755 * nl - 0.0044) * kf) * k], FLANKE: [0.074 * k, 0.040 * k], g: 0.60 / q * k, wiegen: 0.7, schweif: 0.6,
    punkte: Object.fromEntries(Object.entries({ BOD: [0.330, 0], CHE: [0.330, 0.050], LEN: [0.360, -0.070], NEK: [0.345, 0.150], NK2: [0.384 + hy * 0.5, 0.212 + hz * 0.5], HED: [0.420 + hy, 0.268 + hz], KIE: [0.420 + hy - 0.015 * kf, 0.268 + hz + 0.024 * kf], TA1: t.schwanz[0], TA2: t.schwanz[1], TA3: t.schwanz[2] }).map(([b, v]) => { const [y, z] = pt(v); return [P[b], [0, y, z]]; })),
    eigen: ({ rk, ruecken, GANG }) => {
      const mit = (g, f) => d => { const c = GANG0[g](d); return { ...c, f: (p, u) => { c.f(p, u); f(p, u); } }; }, GANG0 = { ...GANG }, [h0, h1] = t.trage, wedel = (p, u, n, a) => { p.tail = [h0, a * S(u * n), h1 * 0.5]; };
      return {
        walk: mit('walk', (p, u) => { p.neck[0] += t.hals; p.head[0] -= t.hals * 0.5; if (t.schleicht) p.y -= 0.012 * k; if (t.wedelt) wedel(p, u, 2, 0.30); else p.tail[0] += h0; }),
        run: mit('run', (p, u) => { p.neck[0] += t.hals * 0.6; if (t.wedelt) p.tail = [h0 * 0.8, 0.12 * S(u), h1 * 0.4]; }),
        gallop: mit('gallop', (p, u) => { p.flex = -0.12 * S(u - 0.30); p.lende = 0.30 * C(u - 0.98) - 0.04; }),
        // schaut sich um, hebt die Nase in den Wind, Hunde wedeln dabei
        idle: () => ({ dur: 5, n: 30, f: (p, u) => { const w = K(u, 0, 0, 0.14, 0, 0.22, 0.45, 0.40, 0.42, 0.50, -0.25, 0.74, -0.28, 0.84, 0, 1, 0), s = K(u, 0, 0, 0.50, 0, 0.58, 1, 0.72, 1, 0.82, 0, 1, 0); ruecken(p, rk.idle(u)); p.neck = [0.06 + t.hals * 0.6 - 0.10 * s + 0.02 * S(u * 2), w, 0]; p.head = [0.04 - 0.12 * s + 0.02 * s * S(u * 12), w * 0.35, 0.05 * S(u)]; p.kiefer = t.wedelt ? 0.10 + 0.05 * S(u * 10) : 0; p.legs[0][2] += 0.012 * k; p.legs[1][2] -= 0.010 * k; p.legs[3][2] += 0.014 * k;
          if (t.wedelt) wedel(p, u, 9, 0.35 * (0.4 + 0.6 * max(0, S(u + 0.1)))); else p.tail = [h0 + 0.10 * S(u), 0.22 * S(u * 2), h1 * 0.5 + 0.12 * S(u * 2 - 0.2)]; } }),
        // liegt auf dem Bauch, Vorderlaeufe nach vorn, der Kopf ruht auf den Pfoten
        sleep: () => ({ dur: 6, n: 18, f: (p, u) => { const b = S(u); p.y = (0.022 - Y(0.222) + 0.002 * b) * k; p.rot = [-0.02, 0, 0.06]; p.lende = 0.10; p.neck = [1.05 + 0.02 * b, 0.10, 0]; p.head = [-0.42 + 0.01 * b, 0.05, 0.05]; p.tail = [0.02, 0.55, 0.10];
          p.legs[0] = [0.050 * k, 0, (Z(0.160) + 0.11 * q) * k, 0]; p.legs[1] = [-0.044 * k, 0, (Z(0.160) + 0.095 * q) * k, 0]; p.legs[2] = [0.100 * k, 0.010 * k, Z(-0.045) * k, -0.10]; p.legs[3] = [-0.085 * k, 0.010 * k, Z(-0.055) * k, -0.10]; p.pole[2] = [0.25, 0.5, 1]; p.pole[3] = [-0.25, 0.5, 1]; } }),
        // Only dogs sit on their haunches, with straight forelegs and a slow head tilt.
        ...(name === 'hund' ? { sit: () => ({ dur: 6, n: 24, f: (p, u) => { const a = -0.66, b = S(u * 3), h = HINTEN[0], s = K(u, 0, 0, 0.42, 0, 0.50, 1, 0.70, 1, 0.80, 0, 1, 0), w = K(u, 0, 0, 0.10, 0, 0.18, 0.34, 0.32, 0.30, 0.40, 0, 1, 0), bod = Y(0.330) * k;
          p.rot = [a, 0, 0]; p.flex = -0.10 + 0.012 * b; p.lende = 0.10; p.y = 0.128 * k - bod - ((h[0] - bod) * Math.cos(a) - h[1] * sin(a)); p.z = -0.010 * k; p.neck = [0.30 - 0.02 * b, w, 0.10 * s]; p.head = [0.46 + 0.02 * b, w * 0.4, 0.34 * s]; p.kiefer = 0.08 + 0.04 * S(u * 12) * (1 - s);
          p.tail = [1.24, 0.42 * S(u * 6) * (0.35 + 0.65 * max(0, S(u + 0.1))), 0.10]; for (const i of [0, 1]) p.legs[i] = [(i ? -1 : 1) * 0.040 * k, 0, Z(0.150) * k, 0]; for (const i of [2, 3]) { p.legs[i] = [(i > 2 ? -1 : 1) * 0.078 * k, 0, Z(0.010) * k, 0, 0, 0, 0, (i > 2 ? -1 : 1) * 0.30]; p.pole[i] = [(i > 2 ? -1 : 1) * 0.45, 0.35, 1]; } } }) } : null),
        talk: () => (t.laut === 'heult' ? { dur: 3.2, n: 24, f: (p, u) => { const b = K(u, 0, 0, 0.18, 1, 0.80, 1, 1, 0); p.y = -0.008 * b; p.neck = [-0.42 * b, 0.04 * S(u), 0]; p.head = [-0.72 * b + 0.03 * b * S(u * 5), 0, 0]; p.kiefer = 0.20 * b; p.tail = [0.02, 0.05 * S(u), 0]; } }
          : { dur: 0.8, n: 16, f: (p, u) => { const b = max(0, S(u * 2)) ** 0.6; p.rot = [-0.03 * b, 0, 0]; p.neck = [-0.08 * b, 0, 0]; p.head = [-0.20 * b, 0, 0]; p.kiefer = 0.38 * b; p.tail = [h0, 0.3 * S(u * 3), h1 * 0.5]; } }),
        // Ducken, Vorstoss, Zupacken, Schuetteln
        slash: () => ({ dur: 0.75, n: 20, once: 1, hit: 0.42, f: (p, u) => { const w = K(u, 0, 0, [0.22, 'o'], -1, [0.42, 'i'], 1, 0.70, 0.9, 1, 0), z = max(0, w), a = max(0, -w), s = K(u, 0, 0, 0.42, 0, 0.50, 1, 0.78, 1, 0.9, 0, 1, 0); p.z = (0.075 * z - 0.045 * a) * k; p.y = (-0.030 * a - 0.006 * z) * k; p.rot = [0.10 * a - 0.10 * z, 0, 0]; p.flex = 0.10 * a - 0.08 * z; p.neck = [0.34 * a + 0.16 * z, 0.20 * s * S(u * 5), 0]; p.head = [-0.30 * a - 0.12 * z, 0, 0.22 * s * S(u * 5)]; p.kiefer = K(u, 0, 0, 0.20, 0.20, 0.36, 0.62, 0.44, 0.10, 0.80, 0.10, 1, 0); p.tail = [0.25, 0.1 * S(u * 3), 0.1]; p.legs[0][2] += 0.045 * z * k; p.legs[1][2] += 0.020 * z * k; } }),
      };
    } });
  return { VORN, HINTEN, XV: 0.041 * k, XH: 0.043 * k, HUF, k, bein: t.bein ?? 1, ...A };
}
export const WOLF = hund('wolf'), HUND = hund('hund'), DACKEL = hund('dackel'), KATZE = hund('katze'), RATTE = hund('ratte');
