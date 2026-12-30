// Dunkelkammer des Fotomodus: acht Bildstimmungen und die Tiefenunschärfe als Knoten für die Foto-Kette in js/render/post.js. Die Spielkette erfährt davon nichts.
//   const L = labor(stage); L.an(); L.setze({ stimmung: 'kupfer', staerke: 1, fokus, blende, brennweite, fenster, punkt }); … L.aus()
//   L.daumen('gold', g, 224, 126)   kleines Vorschaubild, gerechnet aus dem letzten gezeichneten Bild (nur der letzte Durchgang läuft neu)
//   L.gross(w, h, fov, leinwand => …)   ein Bild in Zielgröße, fein gerechnet. Alles im selben Takt
// Ein einziger Knotenbaum für alle Stimmungen: umgeschaltet wird über Uniforms, nie über einen Neubau. Alle Maße stehen in Anteilen der Höhe des Bildfensters, deshalb gleichen sich Vorschau und Datei.
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, If, Loop, rtt, uniform, texture, textureSize, screenCoordinate, interleavedGradientNoise, vec2, vec3, vec4, float, int, mix, smoothstep, clamp, max, min, abs, exp, pow, dot, cross, length, normalize, cos, sin, sqrt, fract, floor, log2, exp2, select, step,
} from '../../lib/three.tsl.js';
import { FOTO, G } from '../render/post.js';
import { EngineError } from '../render/engine.js';
import { U, noiseTex } from '../render/atmos.js';

export const STIMMUNGEN = [
  { id: 'gemalt', n: 'Wie gemalt', t: 'So, wie das Land gerade aussieht.', staerke: 1 },
  { id: 'gold', n: 'Erntegold', t: 'Warmes Licht wie am letzten Tag der Ernte.', staerke: 0.85 },
  { id: 'meister', n: 'Alte Meister', t: 'Dunkler Firnis, das Licht fällt nur auf das Wichtige.', staerke: 0.9 },
  { id: 'frost', n: 'Morgenfrost', t: 'Kaltes Licht, Reif auf den Dächern, Dunst über dem Land.', staerke: 0.85 },
  { id: 'miniatur', n: 'Miniatur', t: 'Die Burg als Modell auf dem Tisch des Baumeisters.', staerke: 0.8 },
  { id: 'silber', n: 'Silberstift', t: 'Gezeichnet auf grundiertem Papier, mit weißen Lichtern.', staerke: 1 },
  { id: 'stundenbuch', n: 'Stundenbuch', t: 'Lapis, Zinnober und Blattgold auf Pergament.', staerke: 1 },
  { id: 'kupfer', n: 'Kupferstich', t: 'Mit dem Stichel in die Platte gegraben. Weniger Stärke ergibt einen handkolorierten Druck.', staerke: 1 },
];
const NR = Object.fromEntries(STIMMUNGEN.map((s, i) => [s.id, i])), RMAX = 0.024; // größter Zerstreuungskreis (Halbmesser, Anteil der Fensterhöhe)

// ---------- Regler im Shader ----------
const R = {
  art: uniform(0, 'int'), kraft: uniform(1), fenster: uniform(new THREE.Vector4(0, 0, 1, 1)), punkt: uniform(new THREE.Vector2(0.5, 0.5)),
  fokus: uniform(40), tau: uniform(0.5), blur: uniform(0), band: uniform(0), proben: uniform(32, 'int'), strich: uniform(1),
  proj: uniform(new THREE.Matrix4()), kam: uniform(new THREE.Matrix4()), vor: uniform(new THREE.Vector3(0, 0, 1)), grund: uniform(0), pix: uniform(1 / 1000), gK: uniform(new THREE.Vector2(1000, 1000)), gW: uniform(new THREE.Vector2(125, 125)),
};
const REF = [-1.4, -3.2]; // mittlere Helligkeit (Zweierlogarithmus) eines gewöhnlichen Bildes, tags und nachts
const LUMA = vec3(0.2126, 0.7152, 0.0722), luma = c => dot(c, LUMA), hex = s => { const c = parseInt(s.slice(1), 16); return vec3((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255); }; // Farben im Bildraum
const lage = p => p.sub(R.fenster.xy).div(R.fenster.zw), seite = () => R.proj.element(int(0)).x.div(R.proj.element(int(1)).y); // Lage im Bildfenster 0..1, Seitenverhältnis der Leinwand
const los = (tex, p) => tex.sample(p).level(0), rausch = p => los(texture(noiseTex), p); // r = grobe Wolken, g = feine
const hash = Fn(([p]) => { const a = fract(vec3(p.xyx).mul(0.1031)).toVar(); a.addAssign(dot(a, a.yzx.add(33.33))); return fract(a.x.add(a.y).mul(a.z)); });
const korn = Fn(([p]) => { const i = floor(p).toConst(), f = fract(p).toConst(), u = f.mul(f).mul(float(3).sub(f.mul(2))).toConst(); return mix(mix(hash(i), hash(i.add(vec2(1, 0))), u.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(1)), u.x), u.y); }); // weiches Korn, unabhängig von der Auflösung

const faser = p => korn(vec2(p.x.mul(0.80).sub(p.y.mul(0.60)), p.x.mul(0.60).add(p.y.mul(0.80)))).mul(0.55).add(korn(vec2(p.x.mul(0.86).add(p.y.mul(1.60)), p.y.mul(0.86).sub(p.x.mul(1.60)))).mul(0.45)); // zwei verdrehte Lagen: ohne sichtbares Raster
let klein = null, winzig = null, mittel = null; // verkleinerte Fassungen des fertigen Bildes: etwa 1000 und 125 Zeilen je Fensterhöhe, dazu die mittlere Helligkeit in einem einzigen Punkt

// Zerstreuungskreis einer Tiefe an einer Bildstelle
const kreis = (z, p) => { const q = abs(z.sub(R.fokus)).div(max(z, 0.01)).sub(R.tau).max(0).mul(R.blur), b = abs(lage(p).y.sub(R.punkt.y)).sub(0.11).max(0).mul(R.band); return clamp(max(q, b), 0, RMAX); }; // Anteil der Fensterhöhe

// ---------- Tiefenunschärfe ----------
// Vorlage (Farbe, Tiefe) -> größter Kreis der Umgebung (1/16) -> Sammeln auf der Goldwinkel-Spirale -> Lücken füllen -> mit der scharfen Vorlage mischen
function unschaerfe({ lit, dep, tiefe, uv, own, parts }, licht) {
  const HF = { type: THREE.HalfFloatType, depthBuffer: false }, fh = R.fenster.w, D = parts.dof = [], ziel = (fn, name, k) => { const n = own(rtt(fn(), null, null, HF)), e = [n, k]; n.name = name; parts.scaled.push(e); D.push({ n, e }); return n; };
  const weit = (p, q) => p.add(q.mul(vec2(fh.div(seite()), fh))); // Versatz in Anteilen der Fensterhöhe
  const flach = ziel(Fn(() => {
    const z = los(dep, uv).r.toConst();
    const rgb = licht ? licht({ uv, dep, rgb: lit.rgb, z, proj: R.proj, kam: R.kam, fokus: R.fokus }) : lit.rgb;
    return vec4(min(rgb, vec3(24)), min(tiefe(z), 4000));
  }), 'foto_vorlage', 1);
  const gross = ziel(Fn(() => {
    const m = float(0).toVar(), n = 9; // größter Kreis im Umkreis: so tastet jede Stelle nur so weit wie nötig, das Rauschen bleibt klein
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = weit(uv, vec2((i - (n - 1) / 2) * RMAX * 2.3 / (n - 1), (j - (n - 1) / 2) * RMAX * 2.3 / (n - 1))).toConst(); m.assign(max(m, kreis(los(flach, q).a, q))); }
    return vec4(m, 0, 0, 1);
  }), 'foto_kreise', 1 / 16);
  const sammeln = ziel(Fn(() => {
    const c = los(flach, uv).toConst(), z0 = c.a, c0 = kreis(z0, uv).toConst(), px = float(1).div(vec2(textureSize(flach, 0)).y.mul(fh)).toConst(), rm = max(los(gross, uv).r, c0).toConst(), aus = vec4(c.rgb, 0).toVar();
    If(rm.greaterThan(px.mul(0.6)), () => {
      const sum = c.rgb.toVar(), n = float(1).toVar(), nah = float(0).toVar(), dreh = interleavedGradientNoise(screenCoordinate.xy).mul(6.2832).toConst(), rand = max(px, rm.mul(0.09)).toConst();
      Loop({ start: int(0), end: R.proben, type: 'int', condition: '<' }, ({ i }) => {
        const t = float(i).add(0.5).div(float(R.proben)), r = sqrt(t).mul(rm).toConst(), a = float(i).mul(2.399963).add(dreh), p = weit(uv, vec2(cos(a), sin(a)).mul(r)).toConst(), s = los(flach, p).toConst(), cs = kreis(s.a, p).toConst();
        const hinten = smoothstep(z0.mul(1.0), z0.mul(1.04), s.a), use = mix(cs, min(cs, c0.mul(1.5)), hinten), m = smoothstep(r.sub(rand), r.add(rand), use).toConst(); // Hintergrund läuft nicht über scharfe Kanten, unscharfer Vordergrund schon
        sum.addAssign(mix(sum.div(n), s.rgb, m)); n.addAssign(1); nah.addAssign(m.mul(smoothstep(z0.mul(0.96), z0.mul(0.88), s.a)));
      });
      aus.assign(vec4(sum.div(n), max(c0, rm.mul(smoothstep(0.02, 0.32, nah.div(float(R.proben)))))));
    });
    return aus;
  }), 'foto_sammeln', 0.5);
  const fuellen = ziel(Fn(() => {
    const c = los(sammeln, uv).toConst(), sum = c.rgb.toVar(), w = float(1).toVar(), r = c.a.mul(1.9).div(sqrt(float(R.proben))).toConst();
    If(c.a.greaterThan(1e-5), () => { for (let i = 0; i < 8; i++) { const a = i * 0.7854 + 0.3, s = los(sammeln, weit(uv, vec2(Math.cos(a), Math.sin(a)).mul(r.mul(i % 2 ? 0.6 : 1)))).toConst(), g = smoothstep(c.a.mul(0.45), c.a.mul(0.8), s.a).toConst(); sum.addAssign(s.rgb.mul(g)); w.addAssign(g); } });
    return vec4(sum.div(w), c.a);
  }), 'foto_fuellen', 0.5);
  const scharf = ziel(Fn(() => {
    const f = los(flach, uv).toConst(), w = los(fuellen, uv).toConst(), px = float(1).div(vec2(textureSize(flach, 0)).y.mul(fh));
    // Beim bewegten Bild zählt an der Silhouette die volle Auflösung. Der
    // halb aufgelöste Hintergrund würde sonst in Nasen und Finger hineinlaufen.
    const radius = kreis(f.a, uv);
    return vec4(mix(f.rgb, w.rgb, smoothstep(px.mul(0.5), px.mul(1.6), licht ? radius : max(w.a, radius))), 1);
  }), 'foto_scharf', 1);
  if (licht) return scharf; // Nur die Fotostimmungen brauchen die drei kleinen Belichtungsvorlagen.
  const mitte = (tex, g, n, f) => { const k = vec2(1).div(g).toConst(); let m = null; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = f(los(tex, uv.add(k.mul(vec2((i + 0.5) / n - 0.5, (j + 0.5) / n - 0.5))))); m = m ? m.add(q) : q; } return m.div(n * n); }; // Flächenmittel
  klein = ziel(Fn(() => vec4(mitte(scharf, R.gK, 3, t => { const c = min(t.rgb, vec3(12)); return c.div(luma(c).add(1)); }), 1)), 'foto_klein', 0.5); // gestaucht: ein Funke überstrahlt nicht alles
  winzig = ziel(Fn(() => vec4(mitte(klein, R.gW, 5, t => { const l = luma(t.rgb); return log2(l.div(max(float(1).sub(l), 0.02)).add(0.01)); }), 0, 0, 1)), 'foto_winzig', 0.06);
  mittel = own(rtt(Fn(() => { let m = float(0); for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) m = m.add(los(winzig, R.fenster.xy.add(R.fenster.zw.mul(vec2((i + 0.5) / 12, (j + 0.5) / 8)))).r); return vec4(m.div(96), 0, 0, 1); })(), 1, 1, HF)); mittel.name = 'foto_mittel'; D.push({ n: mittel }); // die Stimmungen richten sich nach dem Bild, nicht nach festen Helligkeiten
  return scharf;
}

// ---------- Vorlage: malerische Glättung für Tafelbild und Buchmalerei (Kuwahara, vier Felder) ----------
// Flächen werden zu Pinselstrichen, Kanten bleiben stehen
function vorlage({ uv, bild }) {
  const c = los(bild, uv).rgb.toVar(), an = R.art.equal(NR.meister).or(R.art.equal(NR.stundenbuch)).or(R.art.equal(NR.kupfer));
  If(an, () => {
    const q = vec2(R.fenster.w.div(seite()), R.fenster.w).mul(select(R.art.equal(NR.kupfer), float(1 / 560), select(R.art.equal(NR.meister), float(1 / 820), float(1 / 760)))).toConst(), T = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) T.push(los(klein, uv.add(q.mul(vec2(i - 2, j - 2)))).rgb.toConst());
    const sum = vec3(0).toVar(), w = float(0).toVar(); for (const [a, b] of [[0, 0], [2, 0], [0, 2], [2, 2], [1, 1]]) {
      let m = vec3(0), l2 = float(0), W = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const s = T[(a + i) * 5 + b + j], k = Math.exp(-((a + i - 2) ** 2 + (b + j - 2) ** 2) / 4.5); m = m.add(s.mul(k)); l2 = l2.add(luma(s).mul(luma(s)).mul(k)); W += k; } // nahe Proben zählen mehr, sonst stehen Kanten doppelt
      const M = m.div(W).toConst(), l = luma(M), v = max(l2.div(W).sub(l.mul(l)), 0).div(l.mul(l).add(1e-4)), g = float(1).div(v.mul(60).add(0.02)).toConst(), G2 = g.mul(g).mul(g).toConst(); sum.addAssign(M.mul(G2)); w.addAssign(G2);
    }
    const m = sum.div(w).toConst(); c.assign(mix(c, m.div(max(float(1).sub(luma(m)), 0.02)), R.kraft));
  });
  return c;
}

// ---------- Die acht Stimmungen ----------
function stimmung({ s, uv, bild, tiefe, fern }) {
  const f = lage(uv).toConst(), fh = R.fenster.w, as = seite().mul(R.fenster.z).div(fh).toConst(), h = vec2(f.x.mul(as), f.y).toConst(), px = R.pix, schritt = vec2(fh.div(seite()), fh).toConst(); // h = Lage in Fensterhöhen
  const alt = s.toConst(), neu = alt.toVar(), l0 = luma(alt).toConst(), ist = id => R.art.equal(NR[id]), st = (a, b, x) => smoothstep(a, b, x);
  const mal = float(1).sub(st(0.30, 0.78, length(f.sub(0.5).mul(vec2(1, 0.9)))).mul(G.vignette)).toConst(); // Vignette des Spiels, auf das Fenster bezogen
  const gruen = st(0.0, 0.26, alt.g.sub(max(alt.r, alt.b)).div(max(alt.g, 0.02))).toConst(), glut = st(0.22, 0.55, alt.r.sub(alt.b)).mul(st(0.42, 0.75, alt.r)).mul(U.night.mul(0.8).add(0.2)).toConst(), nacht = U.night; // glut: Fenster und Feuer
  const licht0 = los(mittel, vec2(0.5)).r.toConst(), hebe = exp2(clamp(mix(float(REF[0]), float(REF[1]), nacht).sub(licht0), -0.8, 2.5).mul(0.30)).toConst(), l1 = clamp(l0.mul(hebe), 0, 1).toConst(); // dunkle Bilder werden für Stift, Feder und Stichel angehoben
  const nah = (dx, dy, k) => uv.add(schritt.mul(vec2(dx, dy)).mul(k)), hell = p => luma(los(bild, p).rgb);
  const strahl = p => vec3(p.x.mul(2).sub(1).mul(R.proj.element(int(0)).x), float(1).sub(p.y.mul(2)).mul(R.proj.element(int(1)).y), -1), ort = p => R.kam.mul(vec4(strahl(p).mul(tiefe(p)), 1)).xyz;

  // Lage der Fläche im Raum: Punkt, Normale, Ableitungen je Fensterhöhe. Je Richtung zählt die Seite mit dem kleineren Tiefensprung
  const flaeche = k => { const P = ort(uv).toConst(), a = ort(nah(1, 0, k)).sub(P).toConst(), b = P.sub(ort(nah(-1, 0, k))).toConst(), c = ort(nah(0, 1, k)).sub(P).toConst(), d = P.sub(ort(nah(0, -1, k))).toConst(), x = select(dot(a, a).lessThan(dot(b, b)), a, b).toConst(), y = select(dot(c, c).lessThan(dot(d, d)), c, d).toConst(); return { P, x: x.div(k), y: y.div(k), n: normalize(cross(y, x)).toConst() }; };
  // Umrisse: 1/z ist auf ebenen Flächen linear, der zweite Unterschied schlägt also nur an Kanten aus
  const umriss = (k, schwelle) => { // aus zwei Stellen je Bildpunkt gemittelt: glatte Linien
    let sum = float(0); for (const o of [-0.3, 0.3]) { const u = uv.add(schritt.mul(vec2(o, o * 0.6)).mul(px)).toConst(), z = tiefe(u).toConst(), e = float(0).toVar(); for (const [x, y] of [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]]) { const q = schritt.mul(vec2(x, y)).mul(k); e.assign(max(e, float(1).div(tiefe(u.add(q))).add(float(1).div(tiefe(u.sub(q)))).sub(float(2).div(z)).mul(z).negate())); } sum = sum.add(st(schwelle, schwelle * 3.2, e)); }
    return sum.mul(0.5).mul(float(1).sub(st(0.0015, 0.007, kreis(tiefe(uv), uv)))); // was unscharf ist, bekommt keine harte Kontur
  };
  const farbkante = (k, a, b) => { const g = q => { const v = luma(los(klein, q).rgb).toConst(); return log2(v.div(max(float(1).sub(v), 0.02)).add(0.02)); }, dx = g(nah(1, 0, k)).sub(g(nah(-1, 0, k))), dy = g(nah(0, 1, k)).sub(g(nah(0, -1, k))); return st(a, b, sqrt(dx.mul(dx).add(dy.mul(dy)))); };
  const halme = P => float(1).sub(st(0.22, 0.60, P.y.sub(R.grund))).mul(max(gruen, nacht)).mul(0.88).oneMinus(); // Gras am Boden bekommt keine Umrisse, sonst wird die Wiese schwarz
  // Örtlicher Kontrast: wie hell ist die Stelle gegen ihre Umgebung (1 = gleich)
  const gegen = (k, eigen = hell(uv)) => { let m = los(winzig, uv).r.mul(2); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) m = m.add(los(winzig, nah(x, y, k)).r); return eigen.add(0.01).div(exp2(m.div(10))); };

  If(ist('gold'), () => {
    const w = vec3(1.10, 1.0, 0.80), c = alt.mul(mix(vec3(1.02, 0.97, 0.90), w, st(0.1, 0.8, l0))).toVar(), tag = float(1).sub(nacht.mul(0.85)).toConst(); c.assign(mix(c, vec3(l0.mul(1.16), l0.mul(0.98), l0.mul(0.50)), gruen.mul(0.55).mul(tag))); // Grün wird Heu
    const b = st(0.02, 0.25, alt.b.sub(alt.r)); c.assign(mix(c, vec3(l0.mul(1.05), l0.mul(0.98), l0.mul(0.92)), b.mul(0.35).mul(tag))); c.assign(mix(c, alt.mul(vec3(1.04, 0.97, 0.86)), nacht.mul(0.7))); c.addAssign(vec3(0.20, 0.10, 0.01).mul(glut).mul(nacht)); c.assign(c.mul(0.93).add(vec3(0.070, 0.042, 0.024))); c.addAssign(vec3(0.16, 0.085, 0.0).mul(st(0.35, 0.95, l0))); neu.assign(c.mul(mal));
  });
  If(ist('meister'), () => {
    const e = f.sub(mix(vec2(0.5), R.punkt, 0.55)).mul(vec2(1, 1.12)), licht = pow(float(1).sub(clamp(length(e).div(0.92), 0, 1)), 0.85).mul(1.25).min(1).toConst(), t = pow(clamp(l0.mul(max(hebe, 1)), 0, 1), mix(float(1.62), float(1.10), licht).sub(nacht.mul(0.18))).toConst(), warm = st(0.05, 0.30, alt.r.sub(alt.b)).toConst();
    const c = mix(vec3(t), alt.mul(t.div(max(l0, 0.004))), mix(float(0.62), float(1.0), warm)).toVar(); c.assign(mix(c, vec3(t.mul(0.98), t.mul(0.90), t.mul(0.52)), gruen.mul(0.62))); c.mulAssign(mix(vec3(1.02, 0.80, 0.56), vec3(1.10, 1.0, 0.80), st(0.05, 0.55, t))); c.addAssign(vec3(0.030, 0.019, 0.010)); c.mulAssign(mix(0.40, 1.16, licht)); const m = max(max(c.r, max(c.g, c.b)), 0.001).toConst(); c.mulAssign(min(float(1), m.sub(0.60).mul(0.46).add(0.60).div(m))); neu.assign(c); // Lichter laufen in Elfenbein aus, statt am hellen Stein auszureißen
  });
  If(ist('frost'), () => {
    const F = flaeche(1 / 520), z = tiefe(uv).toConst(), c = mix(vec3(l0), alt, mix(0.60, 0.08, gruen)).mul(mix(vec3(0.92, 0.98, 1.08), vec3(0.95, 0.985, 1.02), gruen)).toVar();
    const reif = st(0.55, 0.92, F.n.y).mul(st(0.12, 0.5, l1)).mul(st(0.30, 0.62, rausch(F.P.xz.mul(0.11)).g.mul(0.6).add(mix(float(0.5), korn(F.P.xz.mul(9)), exp(z.div(-45))).mul(0.4)))).mul(step(z, fern.mul(0.4))); c.assign(mix(c, vec3(0.80, 0.87, 0.93).mul(l0.mul(0.75).add(0.36)), reif.mul(0.6)));
    const dunst = float(1).sub(exp(z.sub(R.fokus.mul(0.7)).max(0).negate().div(170))).mul(0.52); c.assign(mix(c, mix(vec3(0.74, 0.81, 0.87), vec3(0.17, 0.23, 0.34), U.night), dunst.mul(mix(1, 0.55, U.night)))); c.assign(mix(c, alt.mul(vec3(1.0, 0.97, 0.94)), glut.mul(0.75))); c.assign(mix(c, c.mul(c).mul(float(3).sub(c.mul(2))), 0.30)); c.assign(c.mul(0.93).add(vec3(0.036, 0.048, 0.060))); neu.assign(c.mul(mal));
  });
  If(ist('miniatur'), () => {
    const c = pow(alt, vec3(0.84)).toVar(), k = c.mul(c).mul(float(3).sub(c.mul(2))); c.assign(mix(c, k, 0.42)); const l = luma(c); c.assign(mix(vec3(l), c, 1.15)); c.assign(mix(c, vec3(l.mul(0.86), l.mul(1.10), l.mul(0.46)), gruen.mul(0.50))); c.mulAssign(vec3(1.03, 1.005, 0.97)); neu.assign(c.mul(mal));
  });
  If(ist('silber'), () => {
    const z = tiefe(uv).toConst(), F = flaeche(1 / 520), himmel = step(fern.mul(0.4), z).toConst(), t = clamp(pow(l1, mix(0.74, 0.70, nacht)).mul(pow(clamp(gegen(0.026), 0.3, 3), 0.42)), 0, 1).toConst(), S = R.strich;
    const ton = mix(st(-0.05, 0.92, t), st(0.02, 0.62, t).mul(0.3).add(0.7), himmel).toConst(), a = select(F.n.y.greaterThan(0.8), float(1.22), select(abs(F.n.x).greaterThan(abs(F.n.z)), float(0.86), float(0.58))), r = h.add(rausch(h.mul(0.9)).rg.sub(0.5).mul(0.020)), u = r.x.mul(cos(a)).add(r.y.mul(sin(a))).mul(float(260).div(S)).toConst(), v = r.y.mul(cos(a)).sub(r.x.mul(sin(a))).mul(24).toConst();
    const zug = korn(vec2(u, v.add(hash(vec2(floor(u), 3)).mul(9)))).toConst(), papier = faser(h.mul(560)).mul(0.6).add(faser(h.mul(290)).mul(0.4)).toConst(), dunkel = float(1).sub(ton).toConst(); // Strichlage und Papierkorn
    const e = max(umriss(1 / 900, 0.012), farbkante(1 / 900, 0.8, 2.6).mul(0.55)).mul(float(1).sub(himmel)).mul(halme(F.P)).mul(exp(z.negate().div(260))).mul(0.62), tinte = clamp(dunkel.mul(0.80).mul(zug.mul(0.46).add(0.74)).mul(papier.mul(0.42).add(0.80)).add(e.mul(papier.mul(0.5).add(0.6))), 0, 0.96).toConst();
    const grund = hex('#d9d2c4').mul(papier.mul(0.05).add(0.965)).mul(rausch(h.mul(0.33)).r.mul(0.10).add(0.95)), c = mix(grund, hex('#2a2b31'), tinte).toVar(); c.assign(mix(c, vec3(0.985, 0.98, 0.96), st(0.70, 0.98, t).mul(mix(0.85, 0.35, himmel)).mul(zug.mul(0.5).add(0.6)).mul(papier.mul(0.4).add(0.7)))); neu.assign(c.mul(mix(1, mal, 0.35)));
  });
  If(ist('stundenbuch'), () => {
    const z = tiefe(uv).toConst(), himmel = step(fern.mul(0.4), z).toConst(), t0 = clamp(pow(l1, mix(0.80, 0.84, nacht)).mul(pow(clamp(gegen(0.035), 0.4, 2.5), 0.22)), 0, 1).toConst(), q = t0.mul(5).toConst(), t = floor(q).add(st(0.22, 0.78, fract(q))).div(5).mul(0.8).add(t0.mul(0.2)).toConst(); // fünf weiche Stufen
    const chroma = alt.sub(l0).toConst(), sat = length(chroma).div(l0.add(0.12)).toConst(), d = chroma.div(max(length(chroma), 1e-3)).toConst();
    const farben = [['#1b3a7c', '#7596cb', [-0.55, -0.22, 0.80]], ['#651a11', '#cf6242', [0.82, -0.41, -0.41]], ['#20391d', '#98a95c', [-0.30, 0.70, -0.62]], ['#4a3019', '#d8b06a', [0.60, 0.12, -0.79]]]; // Lapis, Zinnober, Grün, Ocker
    const sum = vec3(0).toVar(), w = float(1e-3).toVar(); for (const [a, b, v] of farben) { const g = pow(max(dot(d, normalize(vec3(...v))), 0), 7).toConst(); sum.addAssign(mix(hex(a), hex(b), st(0.05, 0.85, t)).mul(g)); w.addAssign(g); }
    const stein = mix(mix(hex('#3a332e'), hex('#a89a86'), st(0.0, 0.5, t)), hex('#f3e7cb'), st(0.45, 0.95, t)), c = mix(stein, sum.div(w), st(0.08, 0.36, sat)).toVar(); const weit = float(1).sub(exp(z.sub(45).max(0).div(-130))).mul(float(1).sub(himmel)).toConst(); c.assign(mix(c, mix(mix(hex('#2f5377'), hex('#8fb0bd'), st(0.15, 0.62, t)), hex('#eef0e6'), st(0.62, 0.95, t)), weit.mul(0.72).mul(float(1).sub(nacht)))); // Ferne verblaut, wie es die Buchmaler hielten
    c.assign(mix(c, mix(mix(hex('#0d1738'), hex('#3c5488'), st(0.0, 0.42, t)), hex('#b4bfcb'), st(0.40, 0.85, t)), nacht.mul(st(0.02, 0.12, alt.b.sub(alt.r))).mul(0.86))); // nachts dunkler Lapis, sonst schwimmt alles in Blau
    const hoch = clamp(float(1).sub(f.y), 0, 1), wolke = st(0.55, 0.92, t0).mul(float(1).sub(st(0.05, 0.3, alt.b.sub(alt.r)))), blau = mix(mix(hex('#dfe3da'), hex('#7ea3d4'), st(0.30, 0.62, hoch)), hex('#2450a2'), st(0.55, 1.0, hoch)); // Himmel: Lapis, zum Horizont hell
    const zelle = h.mul(26).toConst(), zi = floor(zelle).toConst(), zf = fract(zelle).sub(0.5).toConst(), zz = hash(zi).toConst(), sp = zf.sub(vec2(hash(zi.add(7.1)), hash(zi.add(3.7))).sub(0.5).mul(0.6)).toConst(), gr = pow(hash(zi.add(13.7)), 3).mul(1.6).add(0.45).toConst(), stern = st(0.76, 0.78, zz).mul(st(0.10, 0.0, abs(sp.x).mul(abs(sp.y)).mul(26).div(gr).add(length(sp).mul(0.62)).div(gr))).mul(st(0.55, 0.95, nacht));
    const hi = mix(mix(blau, hex('#f4ead2'), wolke.mul(0.75)), mix(mix(hex('#2d4a86'), hex('#12265c'), st(0.3, 0.9, hoch)), hex('#f0cf78'), stern), nacht); c.assign(mix(c, hi, himmel));
    const schraeg = fract(h.x.mul(0.6).add(h.y).mul(float(210).div(R.strich)).add(rausch(h.mul(1.3)).g.mul(1.6))), strichel = st(0.36, 0.20, abs(schraeg.sub(0.5))).mul(gruen).mul(st(0.42, 0.72, t0)).mul(st(0.35, 0.6, rausch(h.mul(2.1)).g)); // Muschelgold auf dem Laub
    const glanz = faser(h.mul(150)).mul(0.30).add(0.85), gold = mix(hex('#c98f2e'), hex('#fbe6a4'), st(0.45, 0.95, t0)).mul(glanz), warm = st(0.10, 0.30, alt.r.sub(alt.b)).mul(st(0.60, 0.82, t0)).mul(float(1).sub(himmel)).mul(float(1).sub(weit)); c.assign(mix(c, gold, max(max(strichel.mul(0.55), warm.mul(0.72)), glut.mul(nacht).mul(0.9))));
    const e = max(umriss(1 / 760, 0.012), farbkante(1 / 760, 1.0, 2.4).mul(0.5)).mul(float(1).sub(himmel)).mul(halme(ort(uv))).mul(exp(z.negate().div(320))); c.assign(mix(c, hex('#2b170c'), e.mul(0.80)));
    c.mulAssign(faser(h.mul(400)).mul(0.07).add(0.965).mul(rausch(h.mul(0.5)).g.mul(0.10).add(0.95))); neu.assign(mix(c, hex('#ecdfc4').mul(c.add(0.12)), 0.18).mul(mix(1, mal, 0.6)));
  });
  If(ist('kupfer'), () => {
    const F = flaeche(1 / 620), z = tiefe(uv).toConst(), himmel = step(fern.mul(0.4), z).toConst(), luft = exp(z.negate().div(240)).toConst(), S = max(R.strich, px.mul(175 * 4.2)), abstand = float(1 / 175).mul(S).toConst(), wa = rausch(h.mul(0.9)).rg.sub(0.5).toConst(); let em = float(0); for (let i = 0; i < 6; i++) em = em.add(luma(los(klein, nah(Math.cos(i * 1.047 + 0.3), Math.sin(i * 1.047 + 0.3), 1 / 380)).rgb)); const el = em.div(6).toConst(), eigen = el.div(max(float(1).sub(el), 0.02)).toConst(); // ruhiger Tonwert: Fugen zerhacken sonst die Linien
    const t = clamp(pow(l1, mix(1.12, 0.74, nacht)).mul(pow(clamp(gegen(0.03, eigen), 0.25, 3.2), mix(0.5, 0.36, nacht))).mul(1.09).add(glut.mul(nacht).mul(0.35)), 0, 1).toConst(), dunkel = float(1).sub(t).toConst(), kante = px.mul(0.75);
    // Eine Strichlage: φ läuft quer zu den Linien, g = Änderung je Fensterhöhe. Der Abstand bleibt im Bild gleich, indem weiter weg jede zweite Linie ausläuft
    const lagen = (phi, g, deck) => { const e = log2(float(1).div(abstand.mul(max(g, 1e-4)))).toConst(), F0 = exp2(floor(e)).toConst(), fr = fract(e).toConst(), q = phi.mul(F0).add(wa.x.mul(0.5)).toConst(), S0 = float(1).div(F0.mul(max(g, 1e-4))).toConst(), k = st(0.15, 0.95, fr).toConst(), b = deck.mul(S0).div(k.add(1)).mul(0.5).toConst(), d0 = abs(fract(q.add(0.5)).sub(0.5)).mul(S0), d1 = abs(fract(q).sub(0.5)).mul(S0), lin = (d, w) => st(max(w, kante).add(kante), max(w, kante).sub(kante), d).mul(clamp(w.div(kante), 0, 1)); /* dünner als ein Bildpunkt: blasser statt weg, so bleibt der Tonwert bei jeder Größe gleich */ return max(lin(d0, b), lin(d1, b.mul(k))).mul(st(0.03, 0.075, deck)); };
    const welt = (a, Q = F) => ({ p: dot(Q.P, a), g: length(vec2(dot(Q.x, a), dot(Q.y, a))) }), wahl = (c, a, b) => ({ p: select(c, a.p, b.p), g: select(c, a.g, b.g) }), schirm = w => ({ p: h.x.mul(Math.sin(w)).add(h.y.mul(Math.cos(w))).add(wa.y.mul(0.03)), g: float(1) });
    const quer = abs(F.n.z).greaterThan(abs(F.n.x)).toConst(), boden = F.n.y.greaterThan(0.86).toConst(), dach = F.n.y.greaterThan(0.35).toConst(), V = R.vor, Q = vec3(V.z, 0, V.x.negate());
    const wand1 = welt(vec3(0, 1, 0)), wand2 = wahl(quer, welt(vec3(0.75, 0.66, 0)), welt(vec3(0, 0.66, 0.75))), dach1 = wahl(quer, welt(vec3(1, 0, 0)), welt(vec3(0, 0, 1))), dach2 = wahl(quer, welt(vec3(0.6, 0.8, 0)), welt(vec3(0, 0.8, 0.6))), bod = Z => [welt(V.add(Q.mul(0.12)), Z), welt(V.mul(0.62).add(Q.mul(0.5)), Z)], [bod1, bod2] = bod(F);
    const F2 = flaeche(1 / 170), kam = R.kam.element(int(3)).xyz.toConst(), eben = p => { const v = R.kam.mul(vec4(strahl(p), 0)).xyz.toConst(); return kam.add(v.mul(R.grund.sub(kam.y).div(min(v.y, -0.002)))); }, E0 = eben(uv).toConst(), EB = { P: E0, x: eben(nah(1, 0, 1 / 620)).sub(E0).mul(620).toConst(), y: eben(nah(0, 1, 1 / 620)).sub(E0).mul(620).toConst() };
    const tief = F.P.y.sub(R.grund).lessThan(0.62).and(max(gruen, nacht).greaterThan(0.25)).and(F2.n.y.greaterThan(0.3)).toConst(), wirr = dot(F.n, F2.n).lessThan(0.80).and(tief.not()).toConst(); // Laub und Kleinkram: Striche in der Bildebene
    const [eb1, eb2] = bod(EB), eins = wahl(tief, eb1, wahl(wirr, schirm(0.72), wahl(boden, bod1, wahl(dach, dach1, wand1)))), zwei = wahl(tief, eb2, wahl(wirr, schirm(-0.62), wahl(boden, bod2, wahl(dach, dach2, wand2)))), drei = schirm(1.25);
    const fein = mix(0.45, 1, luft), i1 = lagen(eins.p, eins.g, st(0.11, 0.82, dunkel).mul(0.62).mul(fein)), i2 = lagen(zwei.p, zwei.g, st(0.46, 0.96, dunkel).mul(0.52).mul(fein)), i3 = lagen(drei.p, drei.g, st(0.72, 1.0, dunkel).mul(0.62)), voll = st(0.90, 1.0, dunkel).mul(0.8);
    const hoch = float(1).sub(f.y).toConst(), bank = rausch(vec2(h.x.mul(0.16).add(0.37), h.y.mul(0.42))).r.mul(0.75).add(rausch(vec2(h.x.mul(0.5), h.y.mul(1.5))).g.mul(0.25)).toConst(), frei = st(0.56, 0.50, bank).toConst(), hz = h.y.add(wa.y.mul(0.0035)).mul(mix(1.0, 1.35, nacht)), hd = lagen(hz, mix(float(1.0), float(1.35), nacht), mix(st(0.25, 1.0, hoch).mul(0.30).add(0.05).mul(frei), st(0.05, 0.9, hoch).mul(0.34).add(0.30).mul(frei.mul(0.45).add(0.55)), nacht)), tinteH = hd, tinteL = max(max(i1, i2), max(i3, voll));
    const e = max(umriss(1 / 900, 0.010), farbkante(1 / 1000, 1.0, 2.2).mul(0.75)).mul(float(1).sub(himmel)).mul(halme(F.P)).mul(mix(0.35, 1, luft)), tinte = clamp(max(mix(tinteL, tinteH, himmel), e), 0, 1).mul(faser(h.mul(460)).mul(0.22).add(0.84)).toConst();
    const papier = hex('#efe6d0').mul(rausch(h.mul(0.4)).r.mul(0.10).add(0.95)).mul(faser(h.mul(360)).mul(0.05).add(0.975)).toConst(); neu.assign(mix(papier, hex('#1b1410'), tinte.mul(0.94)).mul(mix(1, mal, 0.25)));
    const matt = mix(vec3(l0), alt, 0.72).mul(0.62).add(0.40); neu.assign(mix(matt.mul(neu), neu, st(0.35, 1.0, R.kraft))); // schwächer: handkoloriert
  });
  If(ist('gemalt'), () => { neu.assign(alt.mul(mal)); });
  const blend = select(ist('kupfer'), st(0.0, 0.45, R.kraft), R.kraft); return mix(alt.mul(mal), clamp(neu, 0, 1), blend);
}

// ---------- Bedienung ----------
export function labor(stage, licht) {
  const eng = () => stage.engine, stand = { stimmung: 'gemalt', staerke: 1, fokus: 40, blende: 0, brennweite: 35, fenster: [0, 0, 1, 1], punkt: null }; let alt = null, fein = false;
  const zielgroessen = (fh, breit = 0, hoch = 0, ss = 0) => { // hoch, ss nur bei der Aufnahme: dann ist die Leinwand noch nicht umgestellt
    const e = eng(), D = e.post?.foto?.dof; R.pix.value = 1 / ((hoch || e.canvas.height || 1000) * fh); if (!D || licht) return; D[2].e[1] = D[3].e[1] = fein ? 1 : 0.5; const b = breit || e.canvas.width, h = hoch || e.canvas.height, s = ss || e.post.scale;
    for (const [i, n, u] of [[5, 1000, R.gK], [6, 125, R.gW]]) { const k = D[i].e[1] = Math.min(1, n / (h * s * fh)); u.value.set(Math.max(1, Math.floor(b * k * s)), Math.max(1, Math.floor(h * k * s))); }
  };
  const schreibe = (s = stand, strich = 1, masse = []) => {
    const c = eng().camera, b = s.blende; R.proj.value = c.projectionMatrixInverse; R.kam.value = c.matrixWorld; const v = R.vor.value.set(0, 0, -1).applyQuaternion(c.quaternion); v.y = 0; if (v.lengthSq() < 1e-4) v.set(0, 1, 0).applyQuaternion(c.quaternion).setY(0); v.normalize();
    R.art.value = NR[s.stimmung] ?? 0; R.kraft.value = s.stimmung === 'gemalt' ? 0 : s.staerke; R.fenster.value.set(...s.fenster); R.punkt.value.set(...(s.punkt || [0.5, 0.5])); R.strich.value = strich; R.proben.value = fein ? 128 : 32;
    if (s === stand || !fein) { const T = stage.terrain, q = c.position, w = stage.world?.N || 0; if (T?.heightAt && w) R.grund.value = T.heightAt(Math.min(w - 1, Math.max(1, q.x + v.x * s.fokus)), Math.min(w - 1, Math.max(1, q.z + v.z * s.fokus))) || 0; }
    R.fokus.value = s.fokus; R.tau.value = 0.5 - 0.44 * b; R.blur.value = 0.09 * b * (s.brennweite / 50) ** 0.7; R.band.value = s.stimmung === 'miniatur' ? 0.10 * s.staerke : 0; zielgroessen(s.fenster[3], ...masse);
  };
  return {
    stand,
    an() {
      const e = eng(); if (alt || !e) return;
      alt = { photoMode: e.photoMode, dof: e.dof };
      FOTO.unschaerfe = pass => unschaerfe(pass, licht);
      FOTO.vorlage = licht ? null : vorlage;
      FOTO.stimmung = licht ? null : stimmung;
      e.post?.freePhoto(); e.photoMode = true; this.setze({});
    },
    aus() { if (!alt) return; const e = eng(); FOTO.unschaerfe = FOTO.vorlage = FOTO.stimmung = null; if (e) { e.post?.freePhoto(); e.photoMode = alt.photoMode; e.dof = alt.dof; } alt = null; },
    setze(o = {}) { for (const k in stand) if (o[k] !== undefined) stand[k] = o[k]; if (!alt) return; eng().dof = { focus: stand.fokus, aperture: stand.blende }; schreibe(); },
    daumen(id, g, dw, dh) {
      const e = eng(); if (!alt || e.lost) return false; const s = { ...stand, stimmung: id, staerke: STIMMUNGEN[NR[id]].staerke }, c = e.canvas, [x, y, w, h] = stand.fenster; schreibe(s, 2.4);
      const p = e.post.foto; if (!p) e._draw(0, { dof: true }); else { if (id === 'miniatur') for (const d of p.dof.slice(1)) d.n.updateBefore({ renderer: e.renderer }); p.pipe.render(); }
      const W = w * c.width, H = h * c.height, k = Math.min(W / dw, H / dh), sw = dw * k, sh = dh * k; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, x * c.width + (W - sw) / 2, y * c.height + (H - sh) / 2, sw, sh, 0, 0, dw, dh);
      schreibe(); if (p && id === 'miniatur') for (const d of p.dof.slice(1)) d.n.updateBefore({ renderer: e.renderer }); return true;
    },
    gross(w, h, fov, auf, ss = 1.5) {
      const e = eng(); if (!alt || e.lost) throw new EngineError('geraet-verloren', 'Gerade ist keine Grafikkarte verfügbar.'); let ja = false, r, x = null; const vorher = [e.canvas.width, e.canvas.height, e.post.scale], zurueck = () => { fein = false; schreibe(stand, 1, vorher); }; fein = true; if (!e.post.foto) e.post.chain(true); schreibe({ ...stand, fenster: [0, 0, 1, 1] }, 1, [w, h, ss]);
      const p = e.photo({ w, h, fov, foto: true, ss, auf: c => { ja = true; try { r = auf(c); } catch (q) { x = q; } zurueck(); } }); p.catch(q => { if (ja) console.warn(q); }); if (!ja) { zurueck(); throw new EngineError('foto', 'Das Bild ließ sich nicht aufnehmen.'); } if (x) throw x; return r;
    },
  };
}
