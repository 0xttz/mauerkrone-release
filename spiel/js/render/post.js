// Nachbearbeitung mit RenderPipeline (r188):
//   Szene (HDR, 4fach MSAA) -> Umgebungsverdeckung (halb, entrauscht) -> Bloom -> [Tiefenunschaerfe nur im Foto] -> Belichtung, Farbstimmung, Vignette -> Leinwand
// Die Leinwand behaelt immer ihre Groesse. Bei dynamischer Aufloesung aendern sich nur die Zwischenziele (setScale), im selben Bild wird neu gezeichnet: kein Flackern.
// Kantenglaettung: MSAA statt TRAA. Figuren laufen im Vertex-Shader und liefern keine Geschwindigkeitsvektoren; TRAA zieht sie zwar nicht sichtbar nach, verwirft bei ihnen aber die Historie, ihre Kanten bleiben treppig (maschine.html?aa=traa).
// Dazu kaemen zwei weitere volle HDR-Ziele, waehrend MSAA auf Apple-Chips im Kachelspeicher aufgeloest wird. FXAA (Stufe low) weicht die Texturen sichtbar auf.
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, If, Loop, pass, rtt, renderOutput, uniform, uv, screenCoordinate, screenSize, textureSize, vec2, vec3, vec4, float, ivec2, mix, smoothstep, clamp, max, min, abs, exp, pow, dot, length, cos, sin, sqrt, select, perspectiveDepthToViewZ, interleavedGradientNoise,
} from '../../lib/three.tsl.js';
import { bloom } from '../../lib/jsm/tsl/display/BloomNode.js';
import { fxaa } from '../../lib/jsm/tsl/display/FXAANode.js';
import { U } from './atmos.js';
import { verdeckung } from './verdeckung.js';
import { clamp as cl, lerp } from '../core/math.js';

const LUMA = vec3(0.2126, 0.7152, 0.0722), luma = c => dot(c, LUMA);

// Farbstimmung, zur Laufzeit verstellbar
export const G = {
  exposure: uniform(0.92),     // am Tag etwas knapper: AgX bleicht warme Farben oberhalb der Mitte aus, Ziegel wird sonst lachsfarben
  contrast: uniform(0.28),     // S-Kurve im Bildraum, nachts 0,20
  saturation: uniform(0.97),   // AgX daempft selbst schon. Obergrenze ist die Wiese in der Sonne mit 45 % Saettigung; nachts 0,90
  warmth: uniform(0.022),      // Lichter warm, Schatten kuehl
  vignette: uniform(0.20),
  aoPower: uniform(1.4),      // Staerke der Umgebungsverdeckung
  bloom: uniform(0.34),
  purkinje: uniform(0.42),     // nachts kippt Dunkles ins Blaue, Gras und Laub am staerksten; Fenster, Ziegel und Herrschaftsfarben bleiben erkennbar
  flash: uniform(0),           // Blitz hebt das Bild an
  focus: uniform(40), aperture: uniform(0.5),   // nur Foto: Schaerfeebene (Tiefe) und Unschaerfe 0..1
};

// Haken des Fotomodus (js/ui/foto-labor.js setzt sie). Nur die Foto-Kette liest sie und nur beim Aufbau: nach jeder Aenderung freePhoto() rufen.
//   unschaerfe({ lit, dep, tiefe, uv, own, parts }) liefert die Vorlage samt Tiefenunschaerfe als Texturknoten · vorlage(o) die Farbe vor der Belichtung · stimmung({ s, ...o }) die fertige Farbe samt Vignette
export const FOTO = { unschaerfe: null, vorlage: null, stimmung: null };

// Catmull-Rom mit fuenf bilinearen Zugriffen: bleibt beim Hochrechnen kleinerer Aufloesungen scharf, bei 1:1 exakt
const resample = (tex, uv0, size) => {
  const p = uv0.mul(size).toConst(), c = p.sub(0.5).floor().add(0.5).toConst(), f = p.sub(c).toConst();
  const w0 = f.mul(f.mul(float(1).sub(f.mul(0.5))).sub(0.5)), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1), w2 = f.mul(f.mul(float(2).sub(f.mul(1.5))).add(0.5)), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
  const wm = w1.add(w2).toConst(), a = c.sub(1).div(size).toConst(), b = c.add(w2.div(wm)).div(size).toConst(), d = c.add(2).div(size).toConst(), x0 = w0.toConst(), x3 = w3.toConst();
  const k = [[b.x, a.y, wm.x.mul(x0.y)], [a.x, b.y, x0.x.mul(wm.y)], [b.x, b.y, wm.x.mul(wm.y)], [d.x, b.y, x3.x.mul(wm.y)], [b.x, d.y, wm.x.mul(x3.y)]];
  let sum = vec3(0), w = float(0), lo = null, hi = null; for (const [x, y, g] of k) { const s = tex.sample(vec2(x, y)).rgb.toConst(); sum = sum.add(s.mul(g)); w = w.add(g); lo = lo ? min(lo, s) : s; hi = hi ? max(hi, s) : s; }
  return clamp(sum.div(w), lo, hi); // auf die Nachbarwerte begrenzt: kein Ueberschwingen an hellen Kanten
};

// At native resolution the filter reduces to the center texel. Compare actual pass sizes, including photo targets.
const sharp = (tex, uv0) => {
  const size = vec2(textureSize(tex, 0)).toConst(), color = vec3(0).toVar();
  If(size.x.equal(screenSize.x).and(size.y.equal(screenSize.y)), () => {
    color.assign(tex.load(ivec2(screenCoordinate.xy)).rgb);
  }).Else(() => { color.assign(resample(tex, uv0, size)); });
  return color;
};

// WebKit (Safari, Mac-App) verliert unter macOS 27.2 die Grafikkarte, wenn three.js die MSAA-Ebenen als fluechtigen Speicher anlegt (TRANSIENT_ATTACHMENT).
// Bleiben sie erhalten, laesst three.js ihn weg. Gilt fuer jedes WebKit, damit ein Systemupdate nichts bricht. Wann das wieder weg kann: docs/befunde.md
const WEBKIT = /AppleWebKit/.test(navigator.userAgent) && !/Chrom/.test(navigator.userAgent);
export class Post {
  // o: { samples, ao (Proben, 0 = aus), bloom, fxaa }
  constructor(renderer, scene, camera, o) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.scale = 1; this.dof = false; this.live = null; this.foto = null;
    this.near = uniform(0.5); this.far = uniform(2000); this.aspect = uniform(1.6); this.radius = uniform(0.8); this.linse = uniform(new THREE.Vector4(1, 1, 0, 0));
    this.set(o); this._guard();
  }

  set(o) { this.o = { samples: 4, ao: 12, bloom: true, fxaa: false, ...o }; this._drop(); }
  _drop() { for (const k of ['live', 'foto']) { this[k]?.free(); this[k] = null; } }
  dispose() { this._drop(); this.r.copyFramebufferToTexture = this._copy; }

  // Kopiert ein Material mitten im Bild den Bildspeicher (z. B. brechendes Wasser), muessen die MSAA-Ebenen erhalten bleiben. Sonst werden sie verworfen und kosten auf Apple-Chips keine Bandbreite.
  // Beim ersten solchen Material wird die Kopie einmal ausgelassen und dasselbe Bild gleich mit erhaltenen Ebenen wiederholt. Das bleibt dann so.
  _guard() {
    const r = this.r, orig = this._copy = r.copyFramebufferToTexture; this.keep = false; this.skipped = [];
    r.copyFramebufferToTexture = (...a) => { if (!this.keep && r.getRenderTarget()?.samples > 1) this.keep = this.redo = true; if (this.redo) this.skipped.push(a[0]); else orig.apply(r, a); };
  }

  // Kette aufbauen. dof = Fotomodus
  _chain(dof) {
    const { o, r, near, far } = this, free = [], own = n => { free.push(n); return n; }, dist = d => perspectiveDepthToViewZ(d, near, far).negate(), uv0 = uv();
    const sp = own(pass(this.scene, this.camera, { samples: o.samples, type: THREE.HalfFloatType })); sp.name = 'Szene'; sp.renderTarget.storeMultisampledColorBuffer = this.keep || WEBKIT;
    const col = sp.getTextureNode(), needDepth = o.ao > 0 || dof, dep = needDepth ? sp.getTextureNode('depth') : null; if (!needDepth) sp.renderTarget.storeMultisampledDepthBuffer = this.keep || WEBKIT;
    const parts = { sp, scaled: [], bloom: null };

    // ---- Umgebungsverdeckung: halbe Aufloesung, zwei tiefenbewusste Weichzeichner-Durchgaenge, tiefenbewusst hochgerechnet ----
    let lit = Fn(() => vec4(sharp(col, uv0), 1))();
    if (o.ao > 0) {
      const { tiefe, roh } = verdeckung(dep, { near, far, linse: this.linse, radius: this.radius, proben: o.ao }); for (const n of [own(tiefe), own(roh)]) parts.scaled.push([n, 0.5]);
      const RG = { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false }, GAUSS = [0.26, 0.21, 0.12, 0.05];
      const blur = (read, ax, name) => { // Tiefe steht in y, damit der zweite Durchgang nur eine Textur liest
        const n = own(rtt(Fn(() => {
          const px = vec2(1).div(vec2(textureSize(roh, 0))).mul(ax).toConst(), c = read(uv0).toConst(), out = c.x.toVar();
          If(c.y.lessThanEqual(far.mul(0.4)), () => { // Himmel braucht keine Glaettung
            const tol = float(1).div(c.y.mul(0.010).add(0.02)).toConst(), s = c.x.mul(GAUSS[0]).toVar(), w = float(GAUSS[0]).toVar();
            for (let i = 1; i < 4; i++) for (const q of [-1, 1]) { const t = read(uv0.add(px.mul(i * q))).toConst(), g = max(float(1).sub(abs(t.y.sub(c.y)).mul(tol).div(i)), 0).mul(GAUSS[i]).toConst(); s.addAssign(t.x.mul(g)); w.addAssign(g); }
            out.assign(s.div(w));
          });
          return vec4(out, c.y, 0, 1);
        })(), null, null, RG)); n.name = n.renderTarget.texture.name = name; parts.scaled.push([n, 0.5]); return n;
      };
      const h = blur(p => roh.sample(p).level(0).xy, vec2(1, 0), 'ao_quer'), v = blur(p => h.sample(p).level(0).xy, vec2(0, 1), 'ao_hoch');
      lit = Fn(() => {
        const z = dist(dep.sample(uv0).r).toConst(), c = sharp(col, uv0).toConst(), out = c.toVar();
        If(z.lessThanEqual(far.mul(0.4)), () => { // Himmel und ferner Horizont ohne Kontaktschatten
          const size = vec2(textureSize(v, 0)).toConst(), p = uv0.mul(size).sub(0.5).toConst(), i0 = p.floor().toConst(), f = p.sub(i0).toConst(), acc = vec2(0).toVar();
          for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const s = v.load(ivec2(clamp(i0.add(vec2(x, y)), vec2(0), size.sub(1)))).xy.toConst(), b = (x ? f.x : float(1).sub(f.x)).mul(y ? f.y : float(1).sub(f.y)).add(0.02), w = b.div(abs(s.y.sub(z)).div(z.mul(0.012)).add(0.08)).toConst(); acc.addAssign(vec2(s.x.mul(w), w));
          }
          const l = luma(c), raw = pow(clamp(acc.x.div(acc.y), 0, 1), G.aoPower);
          // Dunst verschluckt Kontaktschatten, pralle Sonne haelt sie nur wenig zurueck: sie erden Figuren und Haeuser auch im Licht
          const haze = float(1).sub(exp(z.mul(U.fogDen).negate())).mul(smoothstep(18, 90, z)), keep = max(haze, smoothstep(0.3, 2.4, l).mul(0.25)), a = mix(raw, float(1), keep);
          out.assign(c.mul(mix(vec3(0.17, 0.15, 0.145), vec3(1), a)));
        });
        return vec4(out, 1);
      })();
    }

    // ---- Tiefenunschaerfe: Sammeln auf einer Goldwinkel-Spirale, nur im Foto ----
    let src = col;
    if (dof && FOTO.unschaerfe) lit = src = FOTO.unschaerfe({ lit, dep, tiefe: dist, uv: uv0, own, parts });
    else if (dof) {
      const flat = own(rtt(lit, null, null, { type: THREE.HalfFloatType, depthBuffer: false })); flat.name = 'foto_vorlage'; parts.scaled.push([flat, 1]);
      const N = 112, R = 0.017, coc = z => clamp(abs(z.sub(G.focus)).div(z).sub(0.035).max(0).mul(G.aperture).mul(0.085), 0, R); // Anteil der Bildhoehe; kleine Zone bleibt ganz scharf
      const bok = own(rtt(Fn(() => {
        const z0 = dist(dep.sample(uv0).r).toConst(), c0 = coc(z0).toConst(), sum = flat.sample(uv0).rgb.toVar(), n = float(1).toVar(), spin = interleavedGradientNoise(screenCoordinate.xy).mul(6.2832).toConst();
        Loop(N, ({ i }) => {
          const t = float(i).add(0.5).div(N), rad = sqrt(t).mul(R).toConst(), an = float(i).mul(2.399963).add(spin), p = uv0.add(vec2(cos(an).div(this.aspect), sin(an)).mul(rad)).toConst();
          const zs = dist(dep.sample(p).r).toConst(), cs = coc(zs), use = select(zs.greaterThan(z0), min(cs, c0.mul(1.6)), cs), m = smoothstep(rad.sub(0.0016), rad.add(0.0016), use).toConst();
          sum.addAssign(mix(sum.div(n), flat.sample(p).rgb, m)); n.addAssign(1);
        });
        return vec4(sum.div(n), 1);
      })(), null, null, { type: THREE.HalfFloatType, depthBuffer: false })); bok.name = 'foto_unschaerfe'; parts.scaled.push([bok, 1]); lit = bok; src = bok;
    }

    // ---- Bloom: tags nur Glut und Spiegelung, nachts Fenster und Fackeln ----
    let glow = vec3(0);
    if (o.bloom) {
      const b = own(bloom(src, G.bloom, 0.45, mix(float(1.9), float(0.55), U.night))); b.smoothWidth.value = 0.6; parts.bloom = b; glow = b.getTextureNode().sample(uv0).rgb;
      b.highPassFn = Fn(({ input, threshold, smoothWidth }) => { const c = min(input.rgb, vec3(12)).toConst(), l = max(c.r, max(c.g, c.b)); return vec4(c.mul(smoothstep(threshold, threshold.add(smoothWidth), l)), 1); });
    }

    // ---- Belichtung und Farbstimmung ----
    const labor = dof && FOTO.stimmung ? { uv: uv0, bild: lit, tiefe: p => dist(dep.sample(p).level(0).r), fern: far } : null;
    const grade = Fn(() => {
      const c = (labor && FOTO.vorlage ? FOTO.vorlage(labor) : lit.rgb).add(glow).toVar(), l = luma(c).toConst(), glut = float(0).toVar();
      If(U.night.greaterThan(0.0005), () => {
        glut.assign(smoothstep(0.15, 0.5, c.r.sub(c.b).div(max(c.r, 1e-3)))); // glut: Feuer und Fensterlicht, nicht Schnee, Putz oder Blitz
        const green = smoothstep(0.02, 0.38, c.g.sub(max(c.r, c.b)).div(max(c.g, 1e-4))), dark = float(1).sub(smoothstep(0.03, 0.6, l)).mul(U.night).mul(G.purkinje.add(green.mul(0.42))); c.assign(mix(c, vec3(0.56, 0.80, 1.50).mul(l), dark));
      });
      If(G.flash.greaterThan(0.0005), () => {
        c.addAssign(vec3(0.72, 0.82, 1).mul(l.mul(1.1).add(0.035)).mul(G.flash));
      });
      const s = renderOutput(vec4(c.mul(mix(G.exposure, float(1), U.night)), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace, false).rgb.toVar(), k = clamp(s, 0, 1);
      s.assign(mix(k, k.mul(k).mul(float(3).sub(k.mul(2))), mix(G.contrast, float(0.20), U.night))); const g = luma(s).toConst();
      s.assign(mix(vec3(g), s, mix(G.saturation, float(0.90), U.night))); s.mulAssign(mix(vec3(float(1).sub(G.warmth.mul(0.7)), 1, G.warmth.add(1)), vec3(G.warmth.mul(1.3).add(1), G.warmth.mul(0.35).add(1), float(1).sub(G.warmth.mul(1.4))), smoothstep(0.15, 0.75, g)));
      If(U.night.greaterThan(0.0005), () => {
        s.mulAssign(mix(vec3(1), vec3(1.06, 0.86, 0.56), smoothstep(0.52, 0.86, luma(s)).mul(U.night).mul(glut).mul(0.85))); // helles Feuer- und Fensterlicht nachts warm halten, statt ins Weisse zu kippen
      });
      if (labor) return clamp(FOTO.stimmung({ ...labor, s }), 0, 1); // setzt die Vignette selbst, bezogen auf das Bildfenster
      const e = uv0.sub(0.5).mul(vec2(1, 0.9)); s.mulAssign(float(1).sub(smoothstep(0.30, 0.78, length(e)).mul(G.vignette)));
      return clamp(s, 0, 1);
    });
    const dith = interleavedGradientNoise(screenCoordinate.xy).sub(0.5).div(255); // bricht Stufen im Nachthimmel
    let out = vec4(grade(), 1);
    if (o.fxaa) { const t = own(rtt(out, null, null, { type: THREE.UnsignedByteType, depthBuffer: false })); t.name = 'vor_fxaa'; out = vec4(own(fxaa(t)).rgb, 1); }
    const pipe = new THREE.RenderPipeline(r, vec4(out.rgb.add(dith), 1)); pipe.outputColorTransform = false; parts.pipe = pipe; free.push(pipe);
    parts.free = () => { for (const n of free) try { n.dispose?.(); } catch { /* Knoten ohne eigene Ziele */ } };
    return parts;
  }

  // Aufloesung der Szene relativ zur Leinwand (0,3 .. 2). Zwischenziele passen sich im naechsten Bild an.
  setScale(s) { this.scale = s; }
  _apply(p, s) { p.sp.setResolutionScale(s); p.bloom?.setResolutionScale(0.5 * Math.min(1, s)); for (const [n, k] of p.scaled) n.setResolutionScale(k * s); }
  chain(dof) { return dof ? (this.foto ||= this._chain(true)) : (this.live ||= this._chain(false)); }

  // Ein Bild zeichnen. dist = Kameraabstand (steuert den Radius der Verdeckung)
  render({ dist = 40, dof = false, scale = this.scale } = {}) {
    const c = this.camera; this.near.value = c.near; this.far.value = c.far; this.aspect.value = c.aspect; const P = c.projectionMatrix.elements; this.linse.value.set(1 / P[0], 1 / P[5], P[8], P[9]); this.radius.value = cl(lerp(0.42, 1.5, (dist - 12) / 98), 0.35, 1.6);
    const p = this.chain(dof); this._apply(p, scale); p.pipe.render();
    if (this.redo) { this.redo = false; for (const t of this.skipped) t.dispose(); this.skipped.length = 0; const t = p.sp.renderTarget; t.dispose(); // ohne Kopie angelegte Texturen haben das falsche Format
      t.storeMultisampledColorBuffer = t.storeMultisampledDepthBuffer = true; return true; } // einmalig wiederholen
    return false;
  }
  freePhoto() { this.foto?.free(); this.foto = null; }
  async compile() { await this.chain(false).sp.compileAsync(this.r); }
}
