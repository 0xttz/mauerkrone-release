// Umgebungsverdeckung: Kontaktschatten an Mauerfüßen, unter Zinnen, im Gras und zwischen Figuren.
// Verfahren, Zahlen und Streumuster wie GTAONode von three.js r188 (Ground Truth Ambient Occlusion, Jimenez u. a. 2016): 3 Schnitte durch die Halbkugel, je Schnitt 4 Schritte nach beiden Seiten. Das Bild ist dasselbe, die Arbeit nur ein gutes Drittel:
//   1. Gesucht wird in einer eigenen kleinen Tiefe. Die Szenentiefe ist 4fach gespeichert (MSAA), daraus je Pixel dreißigmal zu lesen kostete über eine Millisekunde. Jetzt wird sie einmal abgegriffen und gleich in Entfernung umgerechnet.
//      Genommen wird je Vierergruppe immer dieselbe Stelle, nicht die vorderste: Sonst wachsen Halme und Speere um ein Pixel, und das Gras bekommt dunkle Flecken.
//   2. Die Schnitte liegen parallel zur Bildebene. Entlang der Suche bleibt die Entfernung gleich, ein Schritt ist deshalb eine Addition im Bild statt zweier Matrizen.
//   3. Die Entfernung steht gleich neben der Verdeckung, der Weichzeichner braucht keine zweite Textur.
// Liefert { tiefe, roh }: tiefe = Entfernung (R32F), roh.xy = [Verdeckung, Entfernung]. Beide laufen in halber Auflösung, die Größe setzt Post.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, If, Loop, rtt, uv, textureSize, screenCoordinate, screenSize, interleavedGradientNoise, rand, vec2, vec3, vec4, ivec2, float, int, dot, cross, normalize, length, abs, max, clamp, sqrt, acos, cos, sin, inverseSqrt, select, fract, perspectiveDepthToViewZ } from '../../lib/three.tsl.js';

const ZIEL = { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

// dep = Tiefe der Szene · near, far, radius = Uniforms · linse = Uniform vec4: [1/P00, 1/P11, P02, P12] der Projektionsmatrix · proben = 12 (high) oder 24 (ultra)
export function verdeckung(dep, { near, far, linse, radius, proben }) {
  const uv0 = uv(), SCHRITTE = Math.ceil(proben / 3);
  const tiefe = rtt(Fn(() => vec4(perspectiveDepthToViewZ(dep.load(ivec2(screenCoordinate.xy.floor().add(0.25).mul(vec2(textureSize(dep, 0)).div(screenSize)))).r, near, far).negate(), 0, 0, 1))(), null, null, { type: THREE.FloatType, format: THREE.RedFormat, ...ZIEL });

  const roh = rtt(Fn(() => {
    const S = vec2(textureSize(tiefe, 0)).toConst(), mitte = uv0.mul(S).floor().toConst(), t = (x, y) => tiefe.load(ivec2(mitte.add(vec2(x, y)))).r.toConst();
    const z = t(0, 0), out = float(1).toVar();
    If(z.lessThanEqual(far.mul(0.4)), () => { // Himmel ist frei
      const linseScale = linse.xy.mul(vec2(2, -2)).toConst(), linseBias = linse.zw.add(vec2(-1, 1)).mul(linse.xy).toConst();
      const ort = (p, d) => vec3(p.mul(linseScale).add(linseBias), -1).mul(d); // Bildstelle und Entfernung -> Ort im Blickraum
      const rz = z.reciprocal().toConst(), invS = S.reciprocal().toConst();
      // Flächenrichtung aus den Nachbarn: je Achse zählt die Seite, die sich besser geradlinig fortsetzt (über dem Bild ist 1/Entfernung auf Ebenen gerade), so bleiben Kanten scharf
      const l = t(-1, 0), r = t(1, 0), o = t(0, -1), u = t(0, 1), K = ort(uv0, z).toConst(), krumm = (a, b) => abs(a.reciprocal().mul(2).sub(b.reciprocal()).sub(rz));
      const leftBetter = krumm(l, t(-2, 0)).lessThan(krumm(r, t(2, 0))), downBetter = krumm(u, t(0, 2)).lessThan(krumm(o, t(0, -2)));
      const sx = select(leftBetter, float(-1), float(1)).toConst(), zx = select(leftBetter, l, r).toConst();
      const sy = select(downBetter, float(1), float(-1)).toConst(), zy = select(downBetter, u, o).toConst();
      const dx = ort(uv0.add(vec2(sx, 0).mul(invS)), zx).sub(K).mul(sx);
      const dy = ort(uv0.add(vec2(0, sy).mul(invS)), zy).sub(K).mul(sy.negate());
      const N = normalize(cross(dx, dy)).toConst();
      const V = normalize(K.negate()).toConst(), B = K.add(V.mul(z.mul(0.0005))).toConst(), R2 = radius.mul(radius).toConst(), invR2 = R2.reciprocal().toConst(), ao = float(0).toVar(); // B: ein Hauch zur Kamera hin, damit sich flache Böden nicht selbst verdecken
      // Drehung der Schnitte: magisches Quadrat 5x5, damit der Weichzeichner sie restlos mittelt. Versatz der Schritte: Rauschen
      const px = screenCoordinate.xy.floor().toConst(), mod5 = (a, b, c) => { const q = px.x.mul(a).add(px.y.mul(b)).add(c).toConst(); return q.sub(q.div(5).floor().mul(5)); }, dreh = mod5(4, 4, 1).mul(5).add(mod5(4, 3, 3)).add(1).mul(2 * Math.PI / 25).toConst();
      const versatz = fract(interleavedGradientNoise(screenCoordinate.xy.add(1)).add(rand(uv0))).toConst();
      Loop({ start: int(0), end: int(3), type: 'int', condition: '<', name: 'i' }, ({ i }) => {
        const w = dreh.add(float(i).mul(Math.PI / 3)).toConst(), D = vec2(cos(w), sin(w)).toConst(), quer = normalize(cross(vec3(D, 0), V)).toConst(); // Schnittebene: durch Blickstrahl V und Richtung D
        const n0 = N.sub(quer.mul(dot(N, quer))).toConst(), nl = length(n0).toConst(), n = n0.div(max(nl, 1e-4)).toConst(), ns = dot(n, cross(quer, V)).toConst(), nc = clamp(dot(n, V), 0, 1).toConst(); // Sinus und Kosinus des Winkels zwischen Fläche und Blick
        const H = vec2(ns, ns.negate()).toVar(), weg = D.div(linse.xy).mul(vec2(1, -1)).mul(radius.mul(0.5).mul(rz)).toConst(); // H: Kosinus des höchsten Horizonts je Seite, weg: der ganze Suchradius im Bild
        Loop({ start: int(0), end: int(SCHRITTE), type: 'int', condition: '<', name: 'j' }, ({ j }) => {
          const q = float(j).add(versatz).div(SCHRITTE).toConst(), s = weg.mul(q.mul(q)).toConst(); // quadratisch: nah am Punkt wird dichter gesucht
          for (const [k, p0] of [['x', uv0.add(s)], ['y', uv0.sub(s)]]) {
            const p = p0.toConst(), T = p.mul(S).floor().toConst(), E = ort(p, tiefe.load(ivec2(T)).r).sub(B).toConst(), l2 = dot(E, E).toConst(), h = dot(V, E).mul(inverseSqrt(max(l2, 1e-8)));
            const zaehlt = p.x.greaterThan(0).and(p.x.lessThan(1)).and(p.y.greaterThan(0)).and(p.y.lessThan(1)).and(T.x.notEqual(mitte.x).or(T.y.notEqual(mitte.y))).and(abs(E.z).lessThan(radius));
            H[k].addAssign(select(zaehlt, max(h.sub(H[k]), 0).mul(max(l2.mul(invR2).oneMinus(), 0)), float(0))); // zum Rand des Radius hin zählt ein Hindernis immer weniger
          }
        });
        // Offener Himmel zwischen beiden Horizonten, in geschlossener Form
        const c = clamp(H, -1, 1).toConst(), a = vec2(acos(c.x), acos(c.y)).toConst(), c2 = c.mul(c).mul(2).sub(1).toConst(), s2 = c.mul(sqrt(max(c.mul(c).oneMinus(), 0))).mul(2).toConst();
        const hin = nc.sub(c2.y.mul(nc)).sub(s2.y.mul(ns)).add(a.y.mul(ns).mul(2)), her = nc.sub(c2.x.mul(nc)).add(s2.x.mul(ns)).sub(a.x.mul(ns).mul(2)); ao.addAssign(nl.mul(hin.add(her)).mul(0.25));
      });
      out.assign(clamp(ao.div(3), 0, 1));
    });
    return vec4(out, z, 0, 1);
  })(), null, null, { type: THREE.HalfFloatType, format: THREE.RGFormat, ...ZIEL });
  tiefe.name = tiefe.renderTarget.texture.name = 'tiefe_halb'; roh.name = roh.renderTarget.texture.name = 'ao_roh'; return { tiefe, roh };
}
