// Anzeigen im Gelaende: Auswahlringe, Lebensbalken, Marken, Sammelfahnen, Reichweiten, Kachelflaechen, Wegelinien, Bauvorschau, Mauerzug, verdeckte Truppen.
//   const ov = new Overlay(scene, { heightAt });
//   jedes Bild: ov.begin(); ov.ring(…); ov.bar(…); … ov.end(); ov.update(dt)
// Farbe: 'own' | 'foe' | 'neutral' | 'ally' | 'good' | 'warn' | 'bad', '#rrggbb' oder [r,g,b] linear. Die Form haengt zusaetzlich am Verhaeltnis:
//   eigen = voller Kreis, feindlich = Raute mit Spitzen, neutral = gestrichelter Kreis, verbuendet = Doppelring. Mit o.shape laesst sie sich erzwingen.
// Alles leuchtet aus sich selbst und hat eine dunkle Kante: lesbar auf Gras, Schnee und bei Nacht. Zeichenaufrufe: Boden 1, Balken 1, je Bauteil 1.
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, If, attribute, varying, uniform, texture, positionLocal, positionView, positionWorld, positionGeometry, normalLocal, normalView, normalWorldGeometry, cameraProjectionMatrix, cameraViewMatrix, cameraPosition,
  vec2, vec3, vec4, float, mix, smoothstep, step, clamp as tclamp, max as tmax, min as tmin, abs as tabs, fract, floor as tfloor, atan, length, dot, normalize, sin as tsin, cos as tcos, pow as tpow, fwidth, select,
} from '../../lib/three.tsl.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial } from './material.js';
import { U } from './atmos.js';
import { pull, SDF } from './fx.js';
import { WALLS } from '../data/buildings.js';
import { hash2 } from '../core/rng.js';
import { clamp, lerp, smooth, TAU } from '../core/math.js';

const { sin, cos, min, max, sqrt, hypot, PI, ceil, floor, round } = Math;
export const REL = { own: '#1f7dff', foe: '#ff3d08', neutral: '#ffeec2', ally: '#19c9a4', good: '#5fd64a', warn: '#ffb81f', bad: '#ff3318', free: '#1fd6b4', blocked: '#ff3a1c' };
const SHAPE = { own: 0, foe: 1, neutral: 2, ally: 3 }, WATER = -0.35, _c = new Map();
const rgb = c => { if (c === undefined || c === null) return rgb('own'); if (Array.isArray(c)) return c; if (c.isColor) return [c.r, c.g, c.b]; let q = _c.get(c); if (!q) _c.set(c, q = lin(REL[c] || c)); return q; };
const shapeOf = (c, o) => SHAPE[o?.shape] ?? SHAPE[c] ?? { circle: 0, diamond: 1, dashed: 2, double: 3 }[o?.shape] ?? 0;

// ---------- Zeichen: Abstandsfelder 64 x 64, 0,5 = Kante ----------
const { cap, poly, curve, box2 } = SDF, un = (...d) => min(...d), sub = (a, b) => max(a, -b), arc = (cx, cy, r, a0, a1, n = 9) => { const p = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n) * PI / 180; p.push(cx + cos(a) * r, cy + sin(a) * r); } return p; };
const W = 0.115, L = (...p) => (x, y) => curve(x, y, p, W, W);
// Gestochene Weltzeichen. Im 22-Pixel-Schild stehen dem eigentlichen
// Motiv etwa 14 Pixel zu. Offene Formen und breite, zugespitzte Federzüge
// bewahren den Umriss auch auf Entfernung. Die Kurven entstehen nur einmal.
const schild = [-.67,.54, -.28,.57, 0,.72, .28,.57, .67,.54, .58,-.16, .37,-.52, 0,-.82, -.37,-.52, -.58,-.16];
const klinge = [-.105,-.2, .105,-.2, .085,.57, 0,.9, -.085,.57];
const schwert = (u, v) => min(poly(u, v, klinge), cap(u, v, -.28, -.24, .28, -.24, .086),
  cap(u, v, 0, -.28, 0, -.65, .082), hypot(u, v + .72) - .122);
const ohrBogen = [...arc(.02, .25, .48, 185, -40), .16, -.4, ...arc(-.1, -.46, .23, -10, -166)];
const lauscht = (x, y) => min(curve(x, y, ohrBogen, .126, .108), cap(x, y, -.12, .23, .065, .285, .1, .075));
const wimpel = [-.43,.6, -.15,.71, .1,.7, .39,.54, .76,.56, .48,.22, .76,-.07, .42,-.15, -.1,-.03, -.43,-.1];
const reif = [-.63,-.31, -.8,.39, -.6,.39, -.36,.08, -.22,.12, -.078,.59, .078,.59, .22,.12, .36,.08, .6,.39, .8,.39, .63,-.31];
const auge = [-.87,0, -.5,.36, -.19,.5, .14,.52, .49,.37, .88,.03, .44,-.35, .12,-.5, -.22,-.47, -.55,-.31];
const feuer = [-.37,-.69, -.58,-.38, -.61,-.08, -.46,.34, -.3,.04, -.11,.37, -.09,.91, .21,.6, .29,.25, .51,.45, .62,-.13, .52,-.51, .28,-.73, -.03,-.83];
const glanz = Array.from({ length: 10 }, (_, i) => {
  const a = PI / 2 + i * PI / 5, r = i % 2 ? .34 : .87;
  return [cos(a) * r, sin(a) * r];
}).flat();

const reihe = [.38,-.76, .68,-.68, .58,0, .68,.68, .38,.76];
const pfeil = [-.86,.14, -.35,.1, -.42,.42, .22,0, -.42,-.42, -.35,-.1, -.86,-.14, -.73,0];
const inDieReihe = (x, y) => min(poly(x, y, reihe), poly(x, y, pfeil));
const helm = (x, y) => min(hypot(x, y - .15) - .142, cap(x, y, -.098, -.145, .098, -.145, .101));
const grabkreuz = [-.16,.81, .16,.81, .12,.35, .51,.4, .51,.1, .12,.15, .16,-.71,
  -.16,-.71, -.12,.15, -.51,.1, -.51,.4, -.12,.35];
const flucht = [-.21,0, .36,.54, .48,.38, .19,0, .48,-.38, .36,-.54];
const GLYPH = {
  0: L(...arc(0, 0.3, 0.32, 0, 180), ...arc(0, -0.3, 0.32, 180, 360), 0.32, 0.3), 1: (x, y) => un(curve(x, y, [-0.24, 0.36, 0.06, 0.62, 0.06, -0.62], W, W)), 2: L(...arc(0, 0.27, 0.34, 165, -35), -0.34, -0.6, 0.38, -0.6), 3: L(...arc(-0.02, 0.31, 0.3, 150, -80), ...arc(-0.02, -0.29, 0.33, 80, -150)), 4: L(0.16, -0.62, 0.16, 0.62, -0.38, -0.24, 0.42, -0.24),
  5: L(0.34, 0.6, -0.28, 0.6, -0.31, 0.08, ...arc(-0.02, -0.24, 0.36, 110, -150)), 6: L(0.22, 0.6, -0.16, 0.24, ...arc(0, -0.26, 0.34, 150, 510, 14)), 7: L(-0.36, 0.6, 0.36, 0.6, -0.08, -0.62), 8: (x, y) => un(curve(x, y, arc(0, 0.32, 0.27, 0, 360, 12), W, W), curve(x, y, arc(0, -0.29, 0.33, 0, 360, 12), W, W)), 9: L(...arc(0, 0.26, 0.34, -30, 330, 14), 0.34, 0.2, 0.2, -0.3, -0.16, -0.6),
  rank1: (x, y) => curve(x, y, [-.66,-.24, 0,.31, .66,-.24], .115, .145),
  rank2: (x, y) => min(curve(x, y, [-.61,-.47, 0,.01, .61,-.47], .116, .121), curve(x, y, [-.61,.07, 0,.55, .61,.07], .116, .121)),
  rank3: (x, y) => min(curve(x, y, [-.6,-.62, 0,-.28, .6,-.62], .1, .1),
    curve(x, y, [-.6,-.19, 0,.16, .6,-.19], .1, .1), curve(x, y, [-.6,.24, 0,.62, .6,.24], .1, .1)),
  star: (x, y) => poly(x, y, glanz),
  attack: (x, y) => min(schwert(.75*x - .66*y, .66*x + .75*y), schwert(.75*x + .66*y, .75*y - .66*x)),
  guard: (x, y) => {
    const d = poly(x, y, schild);
    return max(d, min(-d - .15, Math.abs(x) - .092, Math.abs(y - .08) - .09));
  },
  repair: (x, y) => {
    const u = .77*x + .64*y, v = .77*y - .64*x;
    return min(cap(u, v, 0, -.72, 0, .56, .116, .082),
      poly(u, v, [-.54,.21, -.54,.66, -.28,.61, .22,.64, .54,.35, .28,.42, -.2,.29]));
  },
  dig: (x, y) => {
    const u = .82*x - .57*y, v = .82*y + .57*x;
    return min(cap(u, v, 0, .74, 0, -.23, .09), cap(u, v, -.24, .77, .24, .77, .092),
      poly(u, v, [-.35,-.06, .35,-.06, .32,-.46, .19,-.71, 0,-.88, -.2,-.7, -.32,-.46]));
  },
  forbid: (x, y) => min(cap(x, y, -.48, -.51, .5, .52, .154, .11), cap(x, y, -.47, .54, .53, -.48, .115, .16)),
  enter: (x, y) => min(curve(x, y, [-.52,.38, -.52,.51, .06,.8, .64,.51, .64,-.68, -.52,-.68, -.52,-.46], .09, .09),
    cap(x, y, -.82, 0, .09, 0, .091), poly(x, y, [.4,0, -.1,.34, -.04,0, -.1,-.34])),
  climb: (x, y) => {
    const u = x - y * .21;
    return min(cap(Math.abs(u), y, .33, -.77, .33, .77, .096, .079),
      box2(u, Math.abs(y) - .46, .34, .075, .03), box2(u, y, .34, .075, .03));
  },
  patrol: (x, y) => {
    const u = y < 0 ? -x : x, v = Math.abs(y);
    return min(cap(u, v, -.62, .23, .29, .33, .083, .11), poly(u, v, [.82,.36, .18,.69, .26,.33, .21,.02]));
  },
  move: (x, y) => poly(x, y, [0,-.87, -.57,-.03, -.15,-.15, -.17,.8, 0,.64, .17,.8, .15,-.15, .57,-.03]),
  rally: (x, y) => min(cap(x, y, -.47, -.79, -.47, .71, .091), hypot(x + .47, y - .74) - .122, poly(x, y, wimpel)),
  burn: (x, y) => sub(poly(x, y, feuer), poly(x, y, [.01,.03, .23,-.33, .17,-.55, -.12,-.56, -.23,-.35])),
  crown: (x, y) => min(poly(x, y, reif), cap(x, y, -.54, -.57, .54, -.57, .096),
    hypot(Math.abs(x) - .7, y - .42) - .131, hypot(x, y - .64) - .15),
  taub: (x, y) => {
    const strich = cap(x, y, -.68, .62, .68, -.62, .111, .088);
    return min(strich, sub(lauscht(x, y), strich - .122));
  },
  ohr: lauscht,
  liegt: (x, y) => min(hypot(x + .65, y - .08) - .196,
    poly(x, y, [-.26,.16, -.08,.19, .23,.09, .74,.02, .81,-.15, -.26,-.15]), cap(x, y, -.74, -.47, .76, -.47, .07)),
  // Warum ein Fähnlein wankt. Die Spitze trifft die Reihe von der Seite
  // oder von hinten. Drei Helme stehen einem allein gegenüber.
  flanke: inDieReihe,
  ruecken: (x, y) => inDieReihe(y, -x),
  unterzahl: (x, y) => min(helm(x + .52, y - .39), helm(x, y - .39), helm(x - .52, y - .39), helm(x, y + .44)),
  verluste: (x, y) => min(poly(x, y, grabkreuz), cap(x, y, -.26, -.71, .26, -.71, .095)),
  beschuss: (x, y) => min(cap(x, y, .49, .55, -.37, -.42, .084, .103),
    poly(x, y, [-.66,-.74, -.51,-.08, -.34,-.38, -.02,-.52]),
    poly(x, y, [.19,.32, .21,.63, .43,.82, .47,.54, .74,.54, .57,.3])),
  panik: (x, y) => min(poly(x + .68, y, flucht), poly(x, y, flucht), cap(x, y, .7, -.21, .7, .21, .105, .083)),
  sleep: (x, y) => min(curve(x, y, [-.72,.05, -.17,.05, -.72,-.64, -.12,-.64], .1, .117),
    curve(x, y, [.17,.72, .68,.72, .17,.2, .7,.2], .092, .104)),
  warn: (x, y) => min(cap(x, y, 0, .63, 0, -.16, .194, .093), Math.abs(x) + Math.abs(y + .6) - .216),
  eye: (x, y) => {
    const d = poly(x, y, auge);
    return min(max(d, -d - .145), hypot(x - .04, y - .01) - .198);
  },
};
const GI = Object.fromEntries(Object.keys(GLYPH).map((k, i) => [k, i])), GS = 64;
// Zweistellige Nummern: die beiden Ziffern dicht nebeneinander auf einem Blatt. Kein eigener Eintrag in GLYPHS, nur für bar({ squad })
const ZWEI = Array.from({ length: 50 }, (_, i) => String(i + 10)); ZWEI.forEach((k, i) => { GI[k] = Object.keys(GLYPH).length + i; });
let _glyph = null; const glyphTex = () => {
  if (_glyph) return _glyph; const F = Object.values(GLYPH), d = new Uint8Array(GS * GS * (F.length + ZWEI.length)); F.forEach((f, l) => { for (let y = 0; y < GS; y++) for (let x = 0; x < GS; x++) d[(l * GS + y) * GS + x] = clamp(0.5 - f((x + 0.5) / GS * 2 - 1, (y + 0.5) / GS * 2 - 1) * 1.6, 0, 1) * 255; });
  ZWEI.forEach((k, i) => { const l = (F.length + i) * GS * GS; for (const [z, um] of [[+k[0], -15], [+k[1], 15]]) for (let y = 0; y < GS; y++) for (let x = max(0, um); x < min(GS, GS + um); x++) { const o = l + y * GS + x; d[o] = max(d[o], d[(z * GS + y) * GS + x - um]); } });
  const t = _glyph = new THREE.DataArrayTexture(d, GS, GS, F.length + ZWEI.length); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.unpackAlignment = 1; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
};
export const GLYPHS = Object.keys(GLYPH);

// ---------- Bodenmaterial: ein dynamisches Netz fuer alles, was auf dem Gelaende liegt ----------
const K = { RING: 0, BAND: 1, TILE: 2, PATH: 3, MOVE: 4, ATTACK: 5, SPOT: 6 }; // Musterart in aK.x
function groundMaterial(u) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }); m.lights = false;
  const A = varying(attribute('aA', 'vec4')), Q = varying(attribute('aC', 'vec4')), Kn = attribute('aK', 'vec4'), kv = varying(Kn), dist = varying(length(positionView));
  m.vertexNode = pull(positionView, Kn.w.mul(2.55).add(length(positionView).mul(0.0022)));
  m.colorNode = Fn(() => {
    const k = kv.x.mul(255).add(0.5).floor(), sh = kv.y.mul(255).add(0.5).floor(), par = kv.z, p = A.xy.toVar(), r = A.z, t = u.t, px = dist.mul(u.px).toVar(), aa = tmax(fwidth(p.x).add(fwidth(p.y)).mul(0.5), 1e-4).toVar(), lp = length(p).toVar(), W0 = positionWorld, wd = W0.x.add(W0.z).toVar(), fw = fwidth(wd).toVar(); // Ableitungen vor jeder Verzweigung
    const d = float(9).toVar(), hw = float(0.03).toVar(), fill = float(0).toVar(), on = float(1).toVar(), soft = float(0).toVar(); // d Abstand zur Mittellinie, hw halbe Breite, fill Flaeche, on Luecken
    If(k.lessThan(0.5), () => { // Auswahlring
      const q = tabs(p), n = q.x.add(q.y), an = atan(p.y, p.x); hw.assign(tmax(r.mul(0.05).add(0.012), px.mul(0.85)));
      const dia = tabs(n.sub(r.mul(1.22))).mul(0.7071), tip = step(r.mul(0.5), tabs(q.x.sub(q.y))), far = tmax(q.x, q.y), near = tmin(q.x, q.y), spike = tmax(tabs(near).sub(tmax(hw, px)), tabs(far.sub(r.mul(1.34))).sub(r.mul(0.14)));
      const dash = smoothstep(0.30, 0.26, tabs(fract(an.mul(float(8).div(TAU)).add(0.5)).sub(0.5))), circ = tabs(lp.sub(r));
      d.assign(select(sh.lessThan(0.5), circ, select(sh.lessThan(1.5), dia, select(sh.lessThan(2.5), circ, tmin(circ, tabs(lp.sub(r.mul(0.74))))))));
      on.assign(select(sh.lessThan(0.5), float(1), select(sh.lessThan(1.5), float(1), select(sh.lessThan(2.5), dash, float(1)))));
      hw.mulAssign(select(sh.lessThan(0.5), float(1), select(sh.lessThan(1.5), mix(float(0.55), float(1.35), tip), select(sh.lessThan(2.5), float(1.15), float(0.72)))));
      const inn = select(sh.greaterThan(0.5).and(sh.lessThan(1.5)), n.div(r.mul(1.22)), lp.div(r)); fill.assign(tclamp(float(1).sub(inn).mul(6), 0, 1).mul(inn.mul(inn).mul(0.17).add(0.04)));
      If(sh.greaterThan(0.5).and(sh.lessThan(1.5)), () => { soft.assign(float(1).sub(smoothstep(0, aa, spike))); }); // Spitzen der Raute
    }).ElseIf(k.lessThan(1.5), () => { // Reichweite: p.x Bogenlaenge, p.y Abstand nach aussen, r Breite des inneren Saums
      const dash = smoothstep(0.36, 0.30, tabs(fract(p.x.div(1.4).sub(t.mul(0.25))).sub(0.5))), tick = step(p.y, 0).mul(step(float(-0.34), p.y)).mul(step(tabs(fract(p.x.div(2.8)).sub(0.5)), tmax(px.mul(0.8), 0.045).div(2.8)));
      hw.assign(tmax(float(0.045), px.mul(0.9))); d.assign(tabs(p.y)); on.assign(mix(float(1), dash, step(0.5, sh))); soft.assign(tick.mul(float(1).sub(step(0.5, sh))));
      const inw = tclamp(p.y.negate().div(r), 0, 1), hatch = smoothstep(0.30, 0.22, tabs(fract(wd.mul(0.9)).sub(0.5))); fill.assign(step(p.y, 0).mul(tpow(float(1).sub(inw), 2.2).mul(0.21).add(par.mul(0.16).mul(mix(float(0.55), float(1), hatch)))));
    }).ElseIf(k.lessThan(2.5), () => { // Kachel: sh 0 frei, 1 belegt, 2 nur Flaeche, 3 gepunktet
      const e = float(0.5).sub(tmax(tabs(p.x), tabs(p.y))).sub(0.035), s = tabs(fract(wd.mul(2.1)).sub(0.5)), hw2 = tmax(fw.mul(1.05), 0.03), hatch = float(1).sub(smoothstep(float(0.16).sub(hw2), float(0.16).add(hw2), s)), dots = smoothstep(0.17, 0.13, length(fract(W0.xz.mul(3)).sub(0.5)));
      hw.assign(tmax(float(0.026), px.mul(0.7))); d.assign(tabs(e.sub(hw))); on.assign(select(sh.lessThan(1.5), float(1), float(0.55)));
      fill.assign(step(0, e).mul(select(sh.lessThan(0.5), float(0.30), select(sh.lessThan(1.5), hatch.mul(0.62).add(0.16), select(sh.lessThan(2.5), float(0.26), dots.mul(0.6).add(0.10))))));
    }).ElseIf(k.lessThan(3.5), () => { // Weg: wandernde Punkte, p.x Weglaenge, p.y quer, r Gesamtlaenge
      const s = 0.62, u0 = fract(p.x.div(s).sub(t.mul(1.15))).sub(0.5).mul(s), ends = smoothstep(0, 0.35, p.x).mul(smoothstep(0, 0.35, r.sub(p.x))); hw.assign(tmax(float(0.095), px.mul(1.7))); d.assign(length(vec2(u0, p.y))); on.assign(ends); fill.assign(float(1).sub(smoothstep(0, aa, tabs(p.y).sub(tmax(float(0.018), px.mul(0.6))))).mul(0.32));
    }).ElseIf(k.lessThan(4.5), () => { // Ziel: Welle nach aussen, vier Winkel laufen zur Mitte
      const f = fract(par.add(t.mul(0.85))), e = float(1).sub(f), q = tabs(p), x1 = tmax(q.x, q.y), y1 = tmin(q.x, q.y), c = mix(r.mul(0.52), r.mul(0.98), e.mul(e)), ch = tabs(x1.sub(c).sub(y1)).mul(0.7071), arm = step(y1, r.mul(0.34));
      hw.assign(tmax(r.mul(0.07), px.mul(0.95))); d.assign(tmin(select(arm.greaterThan(0.5), ch, float(9)), tmax(lp.sub(r.mul(0.13)), 0))); const wave = tabs(lp.sub(r.mul(f.mul(1.0).add(0.2)))); soft.assign(float(1).sub(smoothstep(0, aa.add(0.01), wave.sub(tmax(px.mul(0.5), r.mul(0.025))))).mul(e).mul(0.85));
    }).ElseIf(k.lessThan(5.5), () => { // Angriff: vier Keile stossen zu, drehen sich langsam
      const a = t.mul(0.7), c = tcos(a), s = tsin(a), g = vec2(c.mul(p.x).sub(s.mul(p.y)), s.mul(p.x).add(c.mul(p.y))), q = tabs(g), x1 = tmax(q.x, q.y), y1 = tmin(q.x, q.y), hit = tpow(tsin(t.mul(5)).mul(0.5).add(0.5), 3), b = r.mul(hit.mul(-0.16).add(0.36)); hw.assign(tmax(r.mul(0.055), px.mul(0.95)));
      d.assign(tmin(tmax(tmax(x1.sub(b.add(r.mul(0.62))), y1.mul(0.86).sub(x1.sub(b).mul(0.42))), 0), tabs(lp.sub(r.mul(0.82))).add(r.mul(0.012)))); fill.assign(tclamp(float(1).sub(lp.div(r.mul(0.82))).mul(6), 0, 1).mul(0.16));
    }).Else(() => { d.assign(tabs(lp.sub(r))); const an = atan(p.y, p.x).add(t.mul(0.5)); on.assign(smoothstep(0.40, 0.34, tabs(fract(an.mul(float(6).div(TAU))).sub(0.5)))); hw.assign(tmax(r.mul(0.05), px.mul(0.85))); fill.assign(tclamp(float(1).sub(lp.div(r)).mul(5), 0, 1).mul(lp.div(r)).mul(0.14)); }); // Standort: gedrehte Bogenstuecke
    const a1 = tmax(tmin(aa, hw), 1e-4), core = tmax(float(1).sub(smoothstep(a1.negate(), a1, d.sub(hw))).mul(on), soft).toVar(), ew = tmax(aa.mul(1.8), mix(float(0.03), float(0.055), U.snow)), edge = float(1).sub(smoothstep(ew.mul(0.35), ew, d.sub(hw))).mul(on).mul(mix(float(0.62), float(0.9), U.snow));
    const ink = tmax(core, edge), ca = Q.w, C0 = Q.xyz.mul(Q.xyz), lum = mix(float(0.80), float(0.62), U.night), cl = mix(C0.mul(0.03), C0, core.div(tmax(ink, 1e-3)));
    const al = float(1).sub(float(1).sub(ink).mul(float(1).sub(fill))).toVar(); return vec4(cl.mul(ink).add(C0.mul(fill).mul(float(1).sub(ink))).div(tmax(al, 1e-3)).mul(lum), al.mul(ca));
  })();
  return m;
}

// ---------- Balken und Zeichen: Bildschirmgroesse in CSS-Pixeln, immer obenauf ----------
function barMaterial(u) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }); m.lights = false; m.toneMapped = true;
  const a = attribute('bA', 'vec4'), b = attribute('bB', 'vec4'), g = attribute('bG', 'vec4'), q = positionGeometry.xy, V = varying(attribute('bC', 'vec4')), G = varying(g), B = varying(b), sz = vec2(a.w, g.z.mul(255)), P0 = varying(q.mul(sz.mul(0.5).add(1.5))), S = varying(sz);
  m.vertexNode = Fn(() => { const c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(a.xyz, 1))).toVar(), n = c.xy.div(c.w).mul(0.5).add(0.5).mul(u.css), s = tfloor(n.add(b.zw).mul(u.dpr).add(0.5)).div(u.dpr).add(q.mul(sz.mul(0.5).add(1.5))); return vec4(s.div(u.css).mul(2).sub(1).mul(c.w), c.z, c.w); })();
  m.colorNode = Fn(() => {
    const p = P0, h = S.mul(0.5), box = (hw, r) => { const e = tabs(p).sub(hw).add(r); return length(tmax(e, 0)).add(tmin(tmax(e.x, e.y), 0)).sub(r); }, cov = d => float(1).sub(smoothstep(-0.5, 0.5, d)), C0 = V.xyz.mul(V.xyz), lum = mix(float(1.05), float(0.62), U.night), out = vec4(0).toVar();
    If(G.x.lessThan(0.002), () => { // Balken: dunkler Rahmen, Fuellung mit Lichtkante, heller Nachlauf, Viertelmarken
      const inn = h.sub(1.25), f = p.x.add(inn.x).div(inn.x.mul(2)), full = tclamp(float(0.5).sub(f.sub(B.x).mul(inn.x.mul(2))), 0, 1), lag = tclamp(float(0.5).sub(f.sub(B.y).mul(inn.x.mul(2))), 0, 1), v = p.y.div(inn.y), tick = step(float(26), S.x).mul(smoothstep(0.9, 0.35, tabs(fract(f.mul(4).add(0.5)).sub(0.5).mul(inn.x.mul(0.5))))).mul(step(0.05, f)).mul(step(f, 0.95));
      const fillC = C0.mul(mix(float(0.72), float(1.12), smoothstep(-0.9, 0.7, v))).add(smoothstep(0.35, 0.8, v).mul(0.10)), tr = mix(vec3(0.012, 0.010, 0.012), vec3(0.95, 0.84, 0.62), lag), c = mix(tr, fillC, full).mul(float(1).sub(tick.mul(0.55)));
      const ci = cov(box(inn, 1.2)), co = cov(box(h, 2.2)); out.assign(vec4(mix(vec3(0.006, 0.005, 0.007), c, ci).mul(lum), co.mul(0.92)));
    }).Else(() => { // Abzeichen: Scheibe oder Schild mit Zeichen
      const s = texture(glyphTex(), p.div(h.y).mul(0.5).mul(G.w.mul(4)).add(0.5)).depth(G.y.mul(255).add(0.5).floor().toInt()).level(0).r.sub(0.5).mul(h.y.div(1.6)).div(G.w.mul(4)), gl = tclamp(s.add(0.5), 0, 1), round0 = step(G.x.mul(255), 1.5), rd = mix(tmin(h.x, h.y), float(2.6), float(1).sub(round0)), dis = box(h, rd), inn = cov(dis.add(1.2));
      out.assign(vec4(mix(vec3(0.006, 0.005, 0.007), mix(C0.mul(0.16), C0.mul(1.05).add(0.04), gl), inn).mul(lum), cov(dis).mul(0.95)));
    });
    return vec4(out.xyz, out.w.mul(V.w));
  })();
  return m;
}

// ---------- Bauvorschau: Baumaterial, halb durchsichtig, eingefaerbt, Randlicht. frei = feine Zeilen, verboten = breite Schraege ----------
function ghostMaterial(u, inst) {
  const team = inst ? undefined : uniform(new THREE.Color('#2c63ad')), m = makeBuildMaterial(inst ? { instanced: true } : { team }), ok = inst ? varying(attribute('iState', 'vec4').z) : u.ok, tint = mix(mix(vec3(...rgb('blocked')), vec3(...rgb('warn')), tclamp(ok.mul(2), 0, 1)), vec3(...rgb('free')), tclamp(ok.mul(2).sub(1), 0, 1)), n = normalView, rim = tpow(float(1).sub(tabs(n.z)), 2.2), t = u.t, w = positionWorld;
  const line = smoothstep(0.30, 0.44, tabs(fract(w.y.mul(3.2).sub(t.mul(0.35))).sub(0.5))), slash = smoothstep(0.20, 0.26, tabs(fract(w.x.add(w.z).add(w.y).mul(0.85).sub(t.mul(0.12))).sub(0.5))), pat = mix(slash, line.mul(0.55), ok), lum = mix(float(1), float(0.55), U.night), c0 = m.colorNode;
  m.colorNode = mix(c0, tint.mul(dot(c0, vec3(0.3, 0.6, 0.1)).mul(mix(float(1.3), float(0.75), U.snow)).add(0.12)), mix(float(0.62), mix(float(0.46), float(0.74), U.snow), ok)); m.emissiveNode = tint.mul(rim.mul(0.75).add(pat.mul(0.24)).add(0.03)).mul(lum); if (!inst) m.maskNode = null;
  m.opacityNode = tclamp(float(0.74).add(rim.mul(0.26)).add(pat.mul(0.12)), 0, 1).mul(u.fade); m.transparent = true; m.depthWrite = false; m.aoNode = null; m.userData.team = team; return m;
}
// Tiefe vorab, eine Spur nach hinten: Beide Durchgänge rechnen die Lage nicht bis aufs letzte Bit gleich, gedrehte Bauten bekamen sonst Löcher
const depthOnly = (inst, src) => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, colorWrite: false, depthWrite: true, fog: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }); m.lights = false; m.positionNode = src.positionNode; return m; };

// ---------- Verdeckte Truppen: nur dort sichtbar, wo etwas mindestens bias Einheiten davor steht (umgekehrter Tiefenvergleich) ----------
// Fuer genaue Umrisse kann eine Figurenansicht dieses Material auf ihre eigene Geometrie legen: makeXrayMaterial({ positionNode, color: vec3-Knoten, mask: Knoten 0..1 })
export function makeXrayMaterial({ positionNode = null, color = null, mask = null, bias = 1.6, fill = 0.30 } = {}) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false }); m.lights = false; if (positionNode) m.positionNode = positionNode;
  m.vertexNode = pull(positionView, bias); const rim = tpow(float(1).sub(tclamp(tabs(normalView.z), 0, 1)), 1.6); m.colorNode = (color || vec3(...rgb('own'))).mul(rim.mul(0.6).add(0.7)).mul(mix(float(1.1), float(0.7), U.night)); m.opacityNode = tclamp(rim.mul(0.7).add(fill).add(U.snow.mul(0.14)), 0, 0.95).mul(mask || 1); return m;
}

// ---------- Modelle ----------
const flagModel = m => { m.groundAO = false; m.cyl(0, 0, 0, 0.17, 0.12, 0.09, 8, { c: P.stoneDark, lay: LAY.ASHLAR, noAO: true }); m.cyl(0, 0.07, 0, 0.10, 0.07, 0.08, 8, { c: P.stone, lay: LAY.ASHLAR, noAO: true }); m.flag(0, 0.1, 0, 0.95, 0.56, { pole: 1.75, cut: 0.55 }); };
const figure = (m, big) => { m.groundAO = false; const c = { c: [1, 1, 1], noAO: true }; if (big) { m.push(); m.move(0, 0.62, -0.05); m.rotX(PI / 2); m.cyl(0, -0.52, 0, 0.17, 0.2, 1.0, 8, c); m.pop(); m.cyl(0, 0, 0.32, 0.05, 0.08, 0.6, 5, c); m.cyl(0, 0, -0.42, 0.05, 0.08, 0.6, 5, c); m.beam(0, 0.68, 0.42, 0, 1.1, 0.66, 0.15, c); m.blob(0, 1.12, 0.78, 0.13, c); m.move(0, 0.55, -0.04); } m.cyl(0, big ? 0.1 : 0, 0, 0.12, 0.17, 0.34, 8, { ...c, skip: 't' }); m.cyl(0, big ? 0.44 : 0.34, 0, 0.17, 0.12, 0.26, 8, c); m.blob(0, big ? 0.86 : 0.77, 0, 0.125, c); m.beam(0.2, 0.3, 0.06, 0.2, 1.05, 0.12, 0.04, c); };
// Mauerstueck 1 x 1 mit Zinnen, Fuss 0,6 im Boden
const wallModel = (k, h) => m => {
  m.groundAO = false; const s = { c: P.stone, lay: LAY.ASHLAR, noAO: true };
  if (k === 'palisade') { for (let i = 0; i < 4; i++) { const x = -0.375 + i * 0.25, y = h - 0.24 + 0.1 * hash2(i, 3, 5); m.cyl(x, -0.6, 0, 0.12, 0.115, y + 0.6, 6, { c: P.wood, lay: LAY.TIMBER, noAO: true, skip: 't' }); m.cyl(x, y, 0, 0.115, 0, 0.24, 6, { c: P.woodPale, lay: LAY.TIMBER, noAO: true }); } m.box(0, h * 0.58, 0.14, 1, 0.12, 0.08, { c: P.oakLight, noAO: true }); return; }
  m.box(0, -0.6, 0, 1, h + 0.6, 1, s); if (k === 'wall') for (const z of [-0.4, 0.4]) m.box(0, h, z, 0.56, 0.56, 0.2, s); else for (const z of [-0.42, 0.42]) m.box(0, h, z, 1, 0.14, 0.16, { ...s, c: P.stoneCap });
};
class Inst { // Modell mit Instanzen; Attribute iTeam (vec3) und iState (vec4) wie im Baumaterial
  constructor(scene, make, mats, cap, order) {
    const m = new Mesher(); m.seed = 5; make(m); const geo = m.toGeometry(); this.cap = cap; this.n = 0; this.prevN = 0; this.tris = m.triCount; const dyn = (a, n) => { const q = new THREE.InstancedBufferAttribute(a, n); q.setUsage(THREE.DynamicDrawUsage); q._r = { start: 0, count: 0 }; q.updateRanges = [q._r]; q.clearUpdateRanges = () => {}; return q; };
    geo.setAttribute('iTeam', this.team = dyn(new Float32Array(cap * 3), 3)); geo.setAttribute('iState', this.state = dyn(new Float32Array(cap * 4), 4)); this.mat = dyn(new Float32Array(cap * 16), 16);
    this.meshes = mats.map((mt, i) => { const e = new THREE.InstancedMesh(geo, mt, cap); e.instanceMatrix = this.mat; e.count = 0; e.visible = false; e.frustumCulled = false; e.renderOrder = order + i; scene.add(e); return e; });
  }
  put(x, y, z, ry, sc, c, s0 = 1, s1 = 0, s2 = 0, s3 = 0.5) { const i = this.n; if (i >= this.cap) return; this.n++; const a = this.mat.array, o = i * 16, cs = cos(ry) * sc, sn = sin(ry) * sc; a[o] = cs; a[o + 2] = -sn; a[o + 5] = sc; a[o + 8] = sn; a[o + 10] = cs; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; this.team.array.set(c, i * 3); const t = this.state.array; t[i * 4] = s0; t[i * 4 + 1] = s1; t[i * 4 + 2] = s2; t[i * 4 + 3] = s3; }
  flush() { const n = this.n; if (n === 0 && this.prevN === 0) return; this.prevN = n; for (const e of this.meshes) { e.count = n; e.visible = n > 0; } if (n) for (const b of [this.mat, this.team, this.state]) { b._r.count = n * b.itemSize; b.needsUpdate = true; } }
}

const _dir = new THREE.Vector3(), NV = 24000, NI = 72000, NB = 1400, FS = 7, tileAt = q => (Array.isArray(q) ? q : [q.x, q.z, q.ok]);

export class Overlay {
  constructor(scene, opts = {}) {
    this.scene = scene; const G0 = this.group = new THREE.Group(); G0.name = 'anzeigen'; scene.add(G0); const hAt = opts.heightAt || (() => 0); // group.visible = false blendet alles aus, z. B. fuer Fotos
    this.h = (x, z) => max(hAt(x, z), WATER); this.linie = opts.linie; this.pings = []; this.t = 0; this.stats = { verts: 0, bars: 0, ms: 0 };
    const u = this.u = { t: uniform(0), px: uniform(0.001), css: uniform(new THREE.Vector2(1280, 720)), dpr: uniform(1), ok: uniform(1), fade: uniform(1), xb: uniform(1.6) };
    const fixRange = b => { const r = { start: 0, count: 0 }; b._r = r; b.updateRanges = [r]; b.clearUpdateRanges = () => {}; return b; };
    this._warm = 0;
    // Boden: Netz mit eigenem Index
    this.F = new Float32Array(NV * FS); this.C = new Uint8Array(NV * 8); this.I = new Uint16Array(NI); this.fb = fixRange(new THREE.InterleavedBuffer(this.F, FS).setUsage(THREE.DynamicDrawUsage)); this.cb = fixRange(new THREE.InterleavedBuffer(this.C, 8).setUsage(THREE.DynamicDrawUsage)); const g = this.geo = new THREE.BufferGeometry(); this.nv = this.ni = 0;
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(this.fb, 3, 0)); g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.fb, 4, 3)); g.setAttribute('aC', new THREE.InterleavedBufferAttribute(this.cb, 4, 0, true)); g.setAttribute('aK', new THREE.InterleavedBufferAttribute(this.cb, 4, 4, true)); this.ix = fixRange(new THREE.BufferAttribute(this.I, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(this.ix); g.setDrawRange(0, 3);
    this.ground = new THREE.Mesh(g, groundMaterial(u)); this.ground.name = 'anzeige-boden'; this.ground.frustumCulled = false; this.ground.renderOrder = 6; G0.add(this.ground);
    // Balken
    const b = this.bars = new THREE.InstancedBufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); b.setIndex([0, 1, 2, 0, 2, 3]); this.BF = fixRange(new THREE.InstancedInterleavedBuffer(new Float32Array(NB * 8), 8).setUsage(THREE.DynamicDrawUsage)); this.BC = fixRange(new THREE.InstancedInterleavedBuffer(new Uint8Array(NB * 8), 8).setUsage(THREE.DynamicDrawUsage)); this.nb = 0;
    b.setAttribute('bA', new THREE.InterleavedBufferAttribute(this.BF, 4, 0)); b.setAttribute('bB', new THREE.InterleavedBufferAttribute(this.BF, 4, 4)); b.setAttribute('bC', new THREE.InterleavedBufferAttribute(this.BC, 4, 0, true)); b.setAttribute('bG', new THREE.InterleavedBufferAttribute(this.BC, 4, 4, true)); b.instanceCount = 0;
    this.hud = new THREE.Mesh(b, barMaterial(u)); this.hud.name = 'anzeige-balken'; this.hud.frustumCulled = false; this.hud.renderOrder = 50; G0.add(this.hud);
    // Fahnen, Mauerzug, verdeckte Truppen, Bauvorschau
    this.flags = new Inst(G0, flagModel, [makeBuildMaterial({ instanced: true })], 32, 0); this.flags.meshes[0].castShadow = true;
    // Test against the scene before the preview writes depth. Keep buried foundations hidden.
    const gi = ghostMaterial(u, true), valid = varying(attribute('iState', 'vec4').z);
    const hidden = makeXrayMaterial({
      color: mix(vec3(...rgb('blocked')), vec3(...rgb('free')), valid),
      mask: smoothstep(0, 0.18, varying(positionGeometry.y)).mul(u.fade).mul(mix(float(1), float(0.72), valid)),
      bias: 0.06, fill: 0.4,
    });
    this.wall = {}; for (const k of ['palisade', 'wallLow', 'wall']) this.wall[k] = new Inst(G0, wallModel(k, WALLS[k].h), [hidden, depthOnly(true, gi), gi], 600, 6);
    const xm = makeXrayMaterial({ color: varying(attribute('iTeam', 'vec3')), bias: u.xb }); this.foot = new Inst(G0, m => figure(m, false), [xm], 700, 4); this.horse = new Inst(G0, m => figure(m, true), [xm], 160, 4); this.sets = [this.flags, this.foot, this.horse, ...Object.values(this.wall)];
    const gm = this.gm = ghostMaterial(u, false), dot = new Mesher(); dot.box(0, -60, 0, 1e-4, 1e-4, 1e-4); const none = this.none = dot.toGeometry(); this.team = gm.userData.team; this.gh = [new THREE.Mesh(none, depthOnly(false, gm)), new THREE.Mesh(none, gm)]; this.gh.forEach((e, i) => { e.frustumCulled = false; e.renderOrder = 7 + i; e.name = 'bauvorschau'; e.receiveShadow = !!i; G0.add(e); });
  }

  // ---------- Bild beginnen und abschliessen ----------
  begin() { this.nv = this.ni = this.nb = 0; for (const s of this.sets) s.n = 0; }
  end() {
    for (let i = this.pings.length - 1; i >= 0; i--) { const p = this.pings[i], k = 1 - p.t / p.life; if (k > 0) this.marker(p.kind, p.x, p.z, p.color, { ...p.o, a: min(1, k * 3) * (p.o?.a ?? 1), phase: 0 }); }
    const empty = !this.ni, warm = this._warm < 5;
    if (warm) this._warm++;
    if (empty) {
      if (warm) { this.nv = 1; this.I[0] = this.I[1] = this.I[2] = 0; this.ni = 3; } // leeres Dreieck haelt die Pipeline waehrend der Aufwaermbilder warm
      this.ground.visible = warm;
      if (!this._empty) {
        this._empty = true;
        this.geo.setDrawRange(0, this.ni);
        if (warm) {
          this.fb._r.start = 0; this.fb._r.count = this.nv * FS; this.fb.needsUpdate = true;
          this.cb._r.start = 0; this.cb._r.count = this.nv * 8; this.cb.needsUpdate = true;
          this.ix._r.start = 0; this.ix._r.count = this.ni; this.ix.needsUpdate = true;
        }
      }
    } else {
      this._empty = false;
      this.ground.visible = true;
      this.geo.setDrawRange(0, this.ni);
      this.fb._r.start = 0; this.fb._r.count = this.nv * FS; this.fb.needsUpdate = true;
      this.cb._r.start = 0; this.cb._r.count = this.nv * 8; this.cb.needsUpdate = true;
      this.ix._r.start = 0; this.ix._r.count = this.ni; this.ix.needsUpdate = true;
    }
    this.bars.instanceCount = this.nb; this.hud.visible = this.nb > 0; if (this.nb) for (const b of [this.BF, this.BC]) { b._r.start = 0; b._r.count = this.nb * 8; b.needsUpdate = true; } for (const s of this.sets) s.flush(); this.stats.verts = this.nv; this.stats.bars = this.nb;
  }
  // camera ist freiwillig, sonst gilt Blickwinkel 35 Grad fuer die Mindestbreite von Linien
  // xb (Tiefenabstand der Umrisse): flacher Blick braucht mehr, sonst scheinen hintere Reihen durch vordere
  update(dt, camera) { this.t += dt; const u = this.u, px = camera?.userData.px, w = px?.[0] || globalThis.innerWidth || 1280, h = px?.[1] || globalThis.innerHeight || 720; u.t.value = this.t; u.css.value.set(w, h); u.dpr.value = globalThis.devicePixelRatio || 1; u.px.value = 2 * Math.tan((camera?.fov || 35) * PI / 360) / (camera?.zoom || 1) / h; if (camera) u.xb.value = clamp(1.6 + (0.56 - Math.asin(clamp(-camera.getWorldDirection(_dir).y, 0, 1))) * 5.7, 1.6, 3.2); for (let i = this.pings.length - 1; i >= 0; i--) if ((this.pings[i].t += dt) >= this.pings[i].life) this.pings.splice(i, 1); }

  // ---------- Bodennetz ----------
  v(x, y, z, a, b, c, d, col, al, k, k1, k2, pl) { const i = this.nv++, o = i * FS, q = i * 8, F = this.F, C = this.C; F[o] = x; F[o + 1] = y; F[o + 2] = z; F[o + 3] = a; F[o + 4] = b; F[o + 5] = c; F[o + 6] = d; C[q] = sqrt(col[0]) * 255; C[q + 1] = sqrt(col[1]) * 255; C[q + 2] = sqrt(col[2]) * 255; C[q + 3] = al * 255; C[q + 4] = k; C[q + 5] = k1; C[q + 6] = k2 * 255; C[q + 7] = pl * 100; return i; }
  room(v, i) { return this.nv + v <= NV && this.ni + i <= NI; }
  // Quadrat mit Halbmass s um (x,z), folgt dem Gelaende. y gesetzt und deutlich ueber dem Boden (Wehrgang, Bruecke): waagrecht
  patch(x, y, z, s, r, col, al, k, k1, k2, yaw = 0) {
    const n = clamp(ceil(s * 2 / 0.42) + 1, 4, 26); if (!this.room(n * n, (n - 1) * (n - 1) * 6)) return; const g = this.h(x, z), dy = y === null ? 0 : y - g, plain = Math.abs(dy) > 0.3, c = cos(yaw), q = sin(yaw), b = this.nv, I = this.I, pl = plain ? 0.06 : 0.12;
    // A ground patch shares one color and style across its entire grid.
    const F = this.F, C = this.C, lift = max(0, dy);
    const red = sqrt(col[0]) * 255, green = sqrt(col[1]) * 255, blue = sqrt(col[2]) * 255;
    let f = b * FS, t = b * 8;
    for (let j = 0; j < n; j++) {
      const lz = (j / (n - 1) * 2 - 1) * s, pz = z + lz;
      for (let i = 0; i < n; i++) {
        const lx = (i / (n - 1) * 2 - 1) * s, px = x + lx;
        F[f++] = px; F[f++] = (plain ? y : this.h(px, pz) + lift) + 0.03; F[f++] = pz;
        F[f++] = c * lx - q * lz; F[f++] = q * lx + c * lz; F[f++] = r; F[f++] = 0;
        C[t++] = red; C[t++] = green; C[t++] = blue; C[t++] = al * 255;
        C[t++] = k; C[t++] = k1; C[t++] = k2 * 255; C[t++] = pl * 100;
      }
    }
    this.nv += n * n;
    let o = this.ni; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = b + j * n + i; I[o++] = a; I[o++] = a + n; I[o++] = a + 1; I[o++] = a + 1; I[o++] = a + n; I[o++] = a + n + 1; } this.ni = o;
  }
  // Auswahlring. o: { shape, a (Deckung), yaw }
  ring(x, y, z, r = 0.42, color = 'own', o) { const sh = shapeOf(color, o); this.patch(x, y, z, r * (sh === 1 ? 1.52 : 1.12) + 0.1, r, rgb(color), o?.a ?? 1, K.RING, sh, 0, o?.yaw || 0); }
  // Reichweite (Linie mit innerem Saum) oder mit o.area Wirkbereich (gestrichelt, Flaeche schraffiert). o: { a, area, fade: Saumbreite }
  circle(x, z, r, color = 'neutral', o) {
    const col = rgb(color), al = o?.a ?? 1, area = !!o?.area, f = min(o?.fade ?? clamp(r * 0.28, 0.6, 3), r), n = clamp(round(r * TAU / 0.5), 28, 260), deep = area ? r : f, k0 = ceil(deep / 0.65), cols = [...Array.from({ length: k0 }, (_, i) => -deep * (1 - i / k0)), -0.12, 0.12].filter((q, i, A) => i >= A.length - 2 || q < -0.3), m = cols.length;
    if (!this.room((n + 1) * m, n * (m - 1) * 6)) return; const b = this.nv, I = this.I; for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = cos(a), s = sin(a); for (const q of cols) { const px = x + c * (r + q), pz = z + s * (r + q); this.v(px, this.h(px, pz) + 0.03, pz, a * r, q, f, 0, col, al, K.BAND, area ? 1 : 0, area ? 1 : 0, 0.07); } }
    let k = this.ni; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = b + i * m + j; I[k++] = a; I[k++] = a + m; I[k++] = a + 1; I[k++] = a + 1; I[k++] = a + m; I[k++] = a + m + 1; } this.ni = k;
  }
  // Kachelflaeche. list: [[x,z],[x,z,ok],{x,z,ok}…] linke obere Ecken. o: { ok: true|false|(x,z)=>bool, color, pattern: 'plain'|'dots', a, y: (x,z)=>feste Höhe oder null }
  tiles(list, o = {}) {
    const f = typeof o.ok === 'function' ? o.ok : null, own = o.color ? rgb(o.color) : null, pat = { plain: 2, dots: 3 }[o.pattern], al = o.a ?? 1, I = this.I;
    for (const q of list) { let [x, z, k] = tileAt(q); const ok = k ?? (f ? f(x, z) : o.ok ?? true), col = own || rgb(ok ? (ok === 0.5 ? 'warn' : 'free') : 'blocked'), t = pat ?? (ok ? 0 : 1), Y = o.y?.(x, z) ?? null, L = o.ort?.(x, z); if (L) [x, z] = L; // ort: Ecke der Marke, wenn sie nicht auf ihrer Kachel liegt
      if (!this.room(5, 12)) return; const b = this.nv; let s = 0; // gleiche vier Dreiecke wie das Gelaende
      for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const y = Y ?? this.h(x + a, z + c); s += y; this.v(x + a, y + 0.02, z + c, a - 0.5, c - 0.5, 0, 0, col, al, K.TILE, t, 0, 0.10); } this.v(x + 0.5, s / 4 + 0.02, z + 0.5, 0, 0, 0, 0, col, al, K.TILE, t, 0, 0.10); let n = this.ni; for (let i = 0; i < 4; i++) { I[n++] = b + (i + 1) % 4; I[n++] = b + i; I[n++] = b + 4; } this.ni = n; }
  }
  // Weg mit wandernden Punkten. points: [[x,z]…], [[x,y,z]…] oder [{x,y?,z}…]
  line(points, color = 'own', o) {
    const P0 = points.map(p => (Array.isArray(p) ? (p.length > 2 ? p : [p[0], null, p[1]]) : [p.x, p.y ?? null, p.z])), col = rgb(color), al = o?.a ?? 1, Q = []; let len = 0; if (P0.length < 2) return;
    for (let i = 0; i < P0.length - 1; i++) { const a = P0[i], b = P0[i + 1], d = hypot(b[0] - a[0], b[2] - a[2]), n = max(1, ceil(d / 0.45)); for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n; Q.push([lerp(a[0], b[0], t), a[1] === null || b[1] === null ? null : lerp(a[1], b[1], t), lerp(a[2], b[2], t), len + d * t]); } len += d; } if (!this.room(Q.length * 2, Q.length * 6)) return;
    const b0 = this.nv, I = this.I, w = o?.w ?? 0.2; for (let i = 0; i < Q.length; i++) { const p = Q[i], a = Q[max(0, i - 1)], c = Q[min(Q.length - 1, i + 1)], dx = c[0] - a[0], dz = c[2] - a[2], l = hypot(dx, dz) || 1; for (const s of [-1, 1]) { const x = p[0] - dz / l * w * s, z = p[2] + dx / l * w * s, g = this.h(x, z); this.v(x, (p[1] === null || Math.abs(p[1] - g) < 0.3 ? g : p[1]) + 0.04, z, p[3], w * s, len, 0, col, al, K.PATH, 0, 0, 0.18); } }
    let k = this.ni; for (let i = 0; i < Q.length - 1; i++) { const a = b0 + i * 2; I[k++] = a; I[k++] = a + 1; I[k++] = a + 2; I[k++] = a + 2; I[k++] = a + 1; I[k++] = a + 3; } this.ni = k;
  }

  // ---------- Balken und Abzeichen ----------
  hudPut(x, y, z, w, h, f0, f1, ox, oy, col, al, type, glyph, zoom) { const i = this.nb; if (i >= NB) return; this.nb++; const F = this.BF.array, C = this.BC.array, o = i * 8; F[o] = x; F[o + 1] = y; F[o + 2] = z; F[o + 3] = w; F[o + 4] = f0; F[o + 5] = f1; F[o + 6] = ox; F[o + 7] = oy; C[o] = sqrt(col[0]) * 255; C[o + 1] = sqrt(col[1]) * 255; C[o + 2] = sqrt(col[2]) * 255; C[o + 3] = al * 255; C[o + 4] = type; C[o + 5] = glyph; C[o + 6] = h; C[o + 7] = zoom * 63.75; }
  // Lebensbalken ueber (x,y,z). w Breite in CSS-Pixeln (34 Truppen, 70–110 Gebaeude), color fehlt = Ampel nach Fuellung.
  // o: { lag: 0..1 heller Nachlauf nach Treffern, rank: 1..3 Winkel, squad: 0..59 Truppnummer, icon: Zeichen, h: Hoehe in Pixeln, a, dx, dy: Pixelversatz nach rechts und oben, team: Farbe des Abzeichens }
  bar(x, y, z, frac, color, w = 34, o) {
    frac = clamp(frac, 0, 1); const col = color ? rgb(color) : frac > 0.6 ? rgb('good') : frac > 0.3 ? rgb('warn') : rgb('bad'), h = o?.h ?? (w > 60 ? 8 : 6), al = o?.a ?? 1, dy = o?.dy ?? 0, dx = o?.dx ?? 0; this.hudPut(x, y, z, w, h, frac, max(frac, o?.lag ?? 0), dx, dy, col, al, 0, 0, 0); if (!o) return;
    const c2 = o.team ? rgb(o.team) : col; let left = dx - w / 2 - 1; if (o.squad !== undefined && o.squad !== null && GI[o.squad] !== undefined) { const b = o.squad > 9 ? 20 : 13; this.hudPut(x, y, z, b, 13, 0, 0, left - b / 2 + 0.5, dy, c2, al, 2, GI[o.squad], 1.12); left -= b; } if (o.icon) this.hudPut(x, y, z, 15, 15, 0, 0, left - 7, dy, c2, al, 1, GI[o.icon] ?? 0, 1.3); if (o.rank) this.hudPut(x, y, z, 14, 12, 0, 0, dx + w / 2 + 7, dy, rgb('#ffcf4a'), al, 2, GI['rank' + clamp(o.rank, 1, 3)], 1.0);
  }
  // Rundes Abzeichen mit Zeichen (siehe GLYPHS), px Durchmesser
  badge(x, y, z, glyph, color = 'neutral', px = 24, o) { this.hudPut(x, y, z, px, px, 0, 0, o?.dx ?? 0, o?.dy ?? 0, rgb(color), o?.a ?? 1, o?.square ? 2 : 1, GI[glyph] ?? 0, 1.42); }

  // ---------- Marken ----------
  // kind: move, attack, rally (Fahne), patrol, guard, repair, dig, burn, climb, enter, forbid, sleep, warn, eye. o: { r, y, a, size: Abzeichen in Pixeln }
  marker(kind, x, z, color, o) {
    const def = { attack: 'foe', forbid: 'bad', burn: 'warn', warn: 'warn' }[kind] || 'own', c = color ?? def, col = rgb(c), a = o?.a ?? 1, y = o?.y ?? null, g = y ?? this.h(x, z), r = o?.r ?? (kind === 'rally' ? 0.5 : 0.62);
    if (kind === 'move') return this.patch(x, y, z, r * 1.3, r, col, a, K.MOVE, 0, o?.phase ?? hash2(x * 7 | 0, z * 7 | 0, 3)); if (kind === 'attack') { this.patch(x, y, z, r * 1.35, r, col, a, K.ATTACK, 0, 0); return; }
    this.patch(x, y, z, r * 1.2, r, col, a, K.SPOT, 0, 0); if (kind === 'rally') { this.flags.put(x, g, z, Math.atan2(-U.wind.value.y, U.wind.value.x), 1, col, 1, 0, 0, hash2(x | 0, z | 0, 7)); return; }
    this.badge(x, g + 0.75 + 0.06 * sin(this.t * 2.6 + x), z, kind, c, o?.size ?? 24, { a, dy: 10 });
  }
  // Marke, die von selbst verschwindet (Klick-Rueckmeldung)
  ping(kind, x, z, color, secs = 1.1, o) { this.pings.push({ kind, x, z, color, life: secs, t: 0, o }); if (this.pings.length > 40) this.pings.shift(); }

  // ---------- Vorschau ----------
  // geometry aus Mesher.toGeometry(), rot 0..3 Vierteldrehungen (Kommawerte erlaubt), ok = baubar. geometry null blendet aus. o: { team: Farbe }
  // Ohne Vorschau bleibt ein winziger Platzhalter unter der Erde im Bild: so ist das Material schon uebersetzt, wenn der erste Bau gesetzt wird
  ghost(geometry, x = 0, y = 0, z = 0, rot = 0, ok = true, o) { const g = geometry || this.none; for (const e of this.gh) { if (e.geometry !== g) e.geometry = g; e.position.set(x, y + 0.01, z); e.rotation.y = rot * PI / 2; } this.u.ok.value = +ok; /* 0 verboten, 0,5 erlaubt mit Warnung, 1 frei */ if (o?.team) this.team.value.setRGB(...rgb(o.team)); }
  // Mauerzug: list wie bei tiles, o: { k: 'wall'|'wallLow'|'palisade'|'moat'|'pitchline', ok }, ok wie bei ghost, auch je Kachel. Je Kachel ein Mauerstueck, Graeben als Flaeche. opts.linie legt schiefe Zuege so hin, wie sie spaeter gezeichnet werden (mauer-wuchs.js)
  walls(list, o = {}) { const k = o.k || 'wall', W1 = this.wall[k], f = typeof o.ok === 'function' ? o.ok : null; this.tiles(list, { ok: o.ok, a: 0.9, pattern: undefined }); if (!W1) return; const G = this.linie?.(list); let n = 0; const N = new Set(list.map(q => { const [x, z] = tileAt(q); return x + ',' + z; }));
    for (const q of list) { const [x, z, own] = tileAt(q), g = G?.[n++], ok = own ?? (f ? f(x, z) : o.ok ?? true), side = (N.has(x + ',' + (z - 1)) || N.has(x + ',' + (z + 1))) && !(N.has((x - 1) + ',' + z) || N.has((x + 1) + ',' + z)), y = (this.h(x, z) + this.h(x + 1, z) + this.h(x, z + 1) + this.h(x + 1, z + 1)) / 4; g ? W1.put(g[0], y, g[1], g[2], 1, [1, 1, 1], 1, 0, +ok) : W1.put(x + 0.5, y, z + 0.5, side ? PI / 2 : 0, 1, [1, 1, 1], 1, 0, +ok); } }
  // Verdeckte eigene Truppe andeuten. Fuer alle eigenen Einheiten aufrufen: sichtbar wird nur, was hinter etwas steht. o: { mounted, s }
  xray(x, y, z, yaw = 0, color = 'own', o) { (o?.mounted ? this.horse : this.foot).put(x, y, z, yaw, o?.s ?? 1, rgb(color)); }
  clear() { this.pings.length = 0; this.begin(); this.end(); this.ghost(null); }
  dispose() { this.scene.remove(this.group); this.group.traverse(e => { if (e.material) e.material.dispose(); if (e.geometry && e.name !== 'bauvorschau') e.geometry.dispose(); }); this.none.dispose(); }
}
