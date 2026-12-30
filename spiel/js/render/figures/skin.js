// Bewegungsspeicher (Fliesskomma-Textur) und Material der Figuren.
// Textur: Zeile 0 = Farbpaletten (16 Klassen zu 16 Farben). Ab Zeile 1 liegen die Einzelbilder, JE_ZEILE nebeneinander (uebergang.js), je NB Knochen zu 3 Texeln.
import * as THREE from '../../../lib/three.webgpu.js';
import {
  Fn, If, select, attribute, varying, texture, textureLoad, uv, positionGeometry, positionWorld, positionViewDirection, normalGeometry, normalLocal, normalView, normalWorldGeometry, cameraPosition, screenCoordinate, positionView, atan, dFdx, dFdy, cross, sign, length, uniformArray, interleavedGradientNoise, vec2, vec3, vec4, float, int, ivec2, mix, smoothstep, clamp, max, min, abs, dot, sin, cos, fract, floor, step, pow, normalize,
} from '../../../lib/three.tsl.js';
import { stoffProbe, stoffProbeFern, STOFFWERTE } from './stoffstapel.js';
import { GLUT, STEIN, ROCK, AERMEL, KRAGEN, GERAET } from './zuordnen.js';
import { U, noiseTex, shadowWithClouds } from '../atmos.js';
import { boe as boeBei, MITTEL } from '../boe.js';
import { lin, CLS } from './mesh.js';
import { NB } from './rig.js';
import { B } from './gelenke.js';
import { istRoss, istTier, rossweht, rossfarbe, deckenfalte } from './ross-fell.js';
import { istVieh, tierform, tierfarbe, tieralter } from './tier-fell.js';
import { PARTEITUCH, HAUT, HAAR, WOLLE, LEINEN, KRAPP, WAID, WAU, GRUEN, LEDER } from './farben.js';
import { DYN, JE_LAGE, JE_ZEILE } from './uebergang.js';
import { wuchsform, mannesfarbe, herrschaft } from './fernbild.js';

const BLK = NB * 3, WID = BLK * JE_ZEILE;
// Farben je Klasse; die Auswahl trifft der Zufallswert der Instanz. Listen mit 16 Eintraegen geben zugleich die Haeufigkeit an
const { grau, dunkel, hell, schiefer, kutte } = WOLLE;
export const TINT = {
  [CLS.SKIN]: HAUT, [CLS.HAIR]: HAAR,
  // Bauernkittel: zehn von sechzehn ungefaerbt, sechs in verwaschenem Krapp, Waid, Wau und Gruen
  [CLS.CLOTH]: [grau, hell, KRAPP.verwaschen, dunkel, WAID.blass, WAID.verwaschen, hell, kutte, GRUEN.verwaschen, grau, LEINEN.dunkel, dunkel, WAU.verwaschen, hell, KRAPP.verwaschen, grau],
  // Hosen, Gugeln, Muetzen: dunkler, jedes vierte gefaerbt
  [CLS.CLOTH2]: [dunkel, schiefer, kutte, KRAPP.verwaschen, dunkel, grau, schiefer, WAID.verwaschen, dunkel, kutte, LEDER.mittel, WAU.verwaschen, grau, dunkel, GRUEN.hell, schiefer],
  // Vieh: einfarbige Landrassen in Rot, Braun, Falb und Schwarz, Schweine borstig und dunkel
  [CLS.COW]: ['#7d5238', '#66462f', '#947350', '#40342c', '#a08a68'], [CLS.COWP]: ['#5d4030', '#b5a68c', '#4a3529', '#2e2723', '#8a6f4e'],
  [CLS.HORSE]: ['#66432e', '#523828', '#86664a', '#3a2a21', '#94784f', '#5c402d', '#8f887c', '#473327'], [CLS.HORSEP]: ['#231b17', '#2a201a', '#a8977a', '#1e1815', '#b5a688', '#231b17', '#6f6a62', '#231b17'],
  [CLS.DOG]: ['#7a6248', '#5c4a38', '#927c5c', '#4d423a', '#6b5d50'], [CLS.DOGP]: ['#332923', '#2a2421', '#4d3c2e', '#262120', '#383029'],
  [CLS.CAT]: ['#a07850', '#78746c', '#403c39', '#a3906f', '#b5ad9c'], [CLS.CATP]: ['#7a5236', '#4b4844', '#262424', '#75593e', '#8f7656'],
  [CLS.HEN]: ['#96693f', '#c4bba8', '#6f4a31', '#b09a72', '#4a3a31', '#a07a4c'],
  [CLS.PIG]: ['#8f7464', '#6b574a', '#a38a76', '#574840'], [CLS.PIGP]: ['#3f3430', '#352c2a', '#57453c', '#2b2422'],
};

export class ClipBank {
  constructor() { this.data = []; this.rows = 0; this.cache = new Map(); }
  // Bewegung backen: n Einzelbilder, fn(u, ziel, versatz) schreibt NB*12 Zahlen. Schleifen decken [0,1) ab, Einmaliges [0,1].
  bake(n, loop, fn) {
    const a = new Float32Array(n * NB * 12); for (let i = 0; i < n; i++) fn(loop ? i / n : i / (n - 1), a, i * NB * 12);
    const row = this.rows; this.data.push(a); this.rows += n; return row;
  }
  texture() {
    const H = 1 + Math.ceil(this.rows / JE_ZEILE), d = new Float32Array(WID * H * 4); let r = 0;
    for (const a of this.data) for (let i = 0; i < a.length; i += NB * 12, r++) d.set(a.subarray(i, i + NB * 12), (WID * (1 + (r / JE_ZEILE | 0)) + BLK * (r % JE_ZEILE)) * 4);
    for (let c = 0; c < 16; c++) for (let i = 0; i < 16; i++) { const t = TINT[c], k = (c * 16 + i) * 4; d.set(t ? [...lin(t[i % t.length]), 1] : [1, 1, 1, 1], k); }
    const t = new THREE.DataTexture(d, WID, H, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
  }
}

// Zweite Knochentafel fuer Haltungen, die das Spiel je Bild selbst mischt (uebergang.js): JE_LAGE Haltungen je Lage, hochgeladen werden nur geaenderte Lagen. Zeilennummern ab DYN zeigen hierher. Hier bleiben es vier Haltungen je Texturzeile
export function mischTafel(tafel) { const t = new THREE.DataArrayTexture(tafel.d, BLK * 4, JE_LAGE / 4, tafel.n / JE_LAGE); t.format = THREE.RGBAFormat; t.type = THREE.FloatType; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; return t; }

// Instanzpuffer: iA = Ort + Blickrichtung, iB = Bildzeile A, Bildzeile B, Mischung, Groesse, iC = Herrschaftsfarbe + Zufall, iD = Ausblendung, Hangneigung vor/links, Stufenwechsel (0 = keiner, w > 0 kommt, -w geht)
export const STRIDE = 16;
// Nummer der Partei fuer den Instanzpuffer, 0 = keine
const PARTEIEN = Object.keys(PARTEITUCH); export const parteiNr = (name, ritter) => name === undefined ? 0 : PARTEIEN.indexOf(ritter && name === 'orden' ? 'ordensritter' : name) + 1;
const LIFT = 0.14; // Die Schattenkarte arbeitet mit rund 0,19 Tiefenversatz. Figuren werfen und empfangen Schatten deshalb um LIFT zur Sonne hin versetzt: der Schatten haengt an den Fuessen, auch bei Huhn und Katze
// Zwei Fassungen sparen Rechenzeit, das Bild bleibt dasselbe:
//   leute = nur fuer Netze ohne Tiermuster (nurLeute in figures.js prueft das am Netz): Fell, Decken, Hoerner und Schweife fehlen. Schon Zweige, die niemand betritt, kosten auf der Karte: Sie belegen in jedem Bildpunkt Speicher
//   fest  = niemand blendet gerade ein, aus oder zwischen zwei Stufen. Ohne discard weiss die Karte vor dem Rechnen, welche Flaeche vorn liegt, und spart sich alles unter Kragen, Rock und Schild samt dem Boden dahinter
//   fern  = Detailstufe 2 und grober: ohne Tangentenrahmen, Faltenrelief und Abplatzer am Schild (stoffProbeFern)
export function makeFigureMaterial(tex, dyn, deform, { leute = false, fest = false, fern = false } = {}) {
  const m = new THREE.MeshStandardNodeMaterial(), iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), iD = attribute('iD', 'vec4');
  const col = attribute('fcol', 'vec4'), sk = attribute('fskin', 'vec4'), ax = attribute('faux', 'vec4'), I = x => x.mul(255).add(0.5).toInt(), seed = fract(iC.w), partei = floor(iC.w).mod(8), ross = step(8, iC.w.mod(16)), fahrt = floor(iC.w.div(16)).div(15); // iC.w = Zufall + Nummer der Partei, beim Ross + 8, darueber in Sechzehnern seine Fahrt (ross-eigen.js)
  const tiere = !leute, voll = dyn && !deform ? 1 : 0; // Verschleiss, Eigenart und Wind gelten im Spiel. Bildnisse und Film behalten ihr abgenommenes Aussehen
  const pat = ax.w.mul(255), geraet = leute ? step(GERAET - 0.5, pat) : step(GERAET - 0.5, pat).mul(float(1).sub(istVieh(pat))), cls = I(sk.w), PARTEI = uniformArray(PARTEIEN.flatMap(k => PARTEITUCH[k].map(h => new THREE.Vector3(...lin(h)))));

  // Welle im Wimpel, L = Abstand vom Schaft. Eckpunkt und Bildpunkt rechnen dieselbe: Ein Tuch aus zwei Dreiecken kann sich nicht biegen, zeigt die Welle aber als Licht und Schatten
  const WIMPEL = 34, wimpelwelle = (L, zufall) => U.time.mul(4.6).add(U.windT.mul(3.6)).add(zufall.mul(40)).sub(L.mul(WIMPEL));

  // ---- Knochenverformung ----
  const bone = (b, row, k) => textureLoad(tex, ivec2(row.bitAnd(JE_ZEILE - 1).mul(BLK).add(b.mul(3)).add(k), row.shiftRight(Math.log2(JE_ZEILE)).add(1)));
  const misch = (b, row, k) => textureLoad(dyn, ivec2(row.bitAnd(3).mul(BLK).add(b.mul(3)).add(k), row.bitAnd(JE_LAGE - 1).shiftRight(2))).depth(row.div(JE_LAGE));
  const place = shadow => Fn(() => {
    const ra = iB.x.add(0.5).toInt().toVar(), rb = iB.y.add(0.5).toInt().toVar(), f = iB.z, b1 = I(sk.x).toVar(), w = sk.z;
    const r0 = vec4(0).toVar(), r1 = vec4(0).toVar(), r2 = vec4(0).toVar();
    // Lead actors upload one solved pose to a 2D texture. Only crowds have an array of blended poses.
    if (!dyn) {
      r0.assign(bone(b1, ra, 0)); r1.assign(bone(b1, ra, 1)); r2.assign(bone(b1, ra, 2));
      If(w.greaterThan(0.004), () => { const b2 = I(sk.y).toVar(); r0.assign(mix(r0, bone(b2, ra, 0), w)); r1.assign(mix(r1, bone(b2, ra, 1), w)); r2.assign(mix(r2, bone(b2, ra, 2), w)); });
    } else If(iB.x.greaterThan(DYN - 0.5), () => { // fertig gemischte Haltung: eine Zeile genuegt
      const r = ra.sub(DYN).toVar(); r0.assign(misch(b1, r, 0)); r1.assign(misch(b1, r, 1)); r2.assign(misch(b1, r, 2));
      If(w.greaterThan(0.004), () => { const b2 = I(sk.y).toVar(); r0.assign(mix(r0, misch(b2, r, 0), w)); r1.assign(mix(r1, misch(b2, r, 1), w)); r2.assign(mix(r2, misch(b2, r, 2), w)); });
    }).Else(() => {
      if (shadow) {
        const rr = select(f.greaterThan(0.5), rb, ra).toVar();
        r0.assign(bone(b1, rr, 0)); r1.assign(bone(b1, rr, 1)); r2.assign(bone(b1, rr, 2));
        If(w.greaterThan(0.004), () => { const b2 = I(sk.y).toVar(); r0.assign(mix(r0, bone(b2, rr, 0), w)); r1.assign(mix(r1, bone(b2, rr, 1), w)); r2.assign(mix(r2, bone(b2, rr, 2), w)); });
      } else {
        r0.assign(bone(b1, ra, 0)); r1.assign(bone(b1, ra, 1)); r2.assign(bone(b1, ra, 2));
        If(w.greaterThan(0.004), () => { const b2 = I(sk.y).toVar(); r0.assign(mix(r0, bone(b2, ra, 0), w)); r1.assign(mix(r1, bone(b2, ra, 1), w)); r2.assign(mix(r2, bone(b2, ra, 2), w)); });
        If(ra.notEqual(rb).and(f.greaterThan(0.001)), () => {
          const t0 = bone(b1, rb, 0).toVar(), t1 = bone(b1, rb, 1).toVar(), t2 = bone(b1, rb, 2).toVar();
          If(w.greaterThan(0.004), () => { const b2 = I(sk.y).toVar(); t0.assign(mix(t0, bone(b2, rb, 0), w)); t1.assign(mix(t1, bone(b2, rb, 1), w)); t2.assign(mix(t2, bone(b2, rb, 2), w)); });
          r0.assign(mix(r0, t0, f)); r1.assign(mix(r1, t1, f)); r2.assign(mix(r2, t2, f));
        });
      }
    });
    const detail = !shadow && deform ? deform(positionGeometry, normalGeometry) : null, wimpel = geraet.mul(step(0.01, ax.z)).mul(voll).toVar(), roh = (detail?.position ?? positionGeometry).toVar();
    if (voll && tiere) If(istVieh(pat).greaterThan(0.5), () => tierform(roh, pat, seed, iB.w)); // Jungtiere, Hoerner, Leibesfuelle (tier-fell.js)
    const p = vec4(voll ? roh.mul(vec3(float(1).sub(wimpel), 1, float(1).sub(wimpel))) : roh, 1), // ein Wimpel haengt nicht starr am Schaft: erst der Punkt am Schaft, das Tuch kommt unten dazu
       n = detail?.normal ?? normalGeometry, q = vec3(dot(r0, p), dot(r1, p), dot(r2, p)).toVar();
    const c = cos(iA.w), s = sin(iA.w), sw = ax.z; q.mulAssign(shadow ? iB.w.mul(step(0.5, iD.x)).mul(step(-0.5, iD.w)) : iB.w); // halb verblasst: kein Schatten mehr
    if (voll && leute) wuchsform(q, seed, iB.w); // keiner so gross und breit wie der andere
    q.y.addAssign(q.z.mul(iD.y).add(q.x.mul(iD.z)));                                                 // Hangneigung (Tiere, Liegende)
    const wp = vec3(q.x.mul(c).add(q.z.mul(s)), q.y, q.z.mul(c).sub(q.x.mul(s))).add(iA.xyz).toVar();
    const ph = U.time.mul(2.4).add(U.windT.mul(2)).add(seed.mul(20)).sub(positionGeometry.x.add(positionGeometry.y).add(positionGeometry.z).mul(9)); // wehende Tuecher
    const dreh = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    if (!shadow) normalLocal.assign(normalize(dreh(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n))).add(vec3(0, 1e-5, 0))));
    if (!voll) wp.addAssign(vec3(sin(ph), sin(ph.mul(1.3).add(1)).mul(0.35), sin(ph.mul(0.8).add(2)).mul(0.8)).mul(sw.mul(0.075).mul(float(1).sub(istRoss(pat).mul(0.7)))).mul(iB.w));
    else { let weg = If(wimpel.greaterThan(0.5), () => {
      // Wimpel und Banner: Richtung aus Wind und Schwere, quer zum Schaft. Beim gefaellten Spiess haengt das Tuch, beim aufrechten weht es. Darueber laeuft eine Welle vom Schaft zur Spitze
      const L = length(roh.xz).toVar(), achse = normalize(dreh(vec3(r0.y, r1.y, r2.y))).toVar(), boe = boeBei(iA.xz).sub(MITTEL).mul(0.55).add(1), zug = vec3(U.wind.x, 0, U.wind.y).mul(U.wind.z.mul(0.30).add(0.38).mul(boe)).add(vec3(0.02, -0.58, 0.03)), hin = normalize(zug.sub(achse.mul(dot(zug, achse).mul(0.86)))).toVar(), quer = normalize(cross(achse, hin)).toVar();
      const welle = wimpelwelle(L, seed).toVar(), hoch = min(L.mul(0.32), 0.060).toVar(); wp.addAssign(hin.mul(L.mul(0.94)).add(quer.mul(sin(welle).add(sin(welle.mul(1.7).add(roh.y.mul(16))).mul(0.3)).mul(hoch))).add(vec3(0, L.mul(L).mul(-0.9), 0)).mul(iB.w));
      if (!shadow) normalLocal.assign(normalize(quer.add(hin.mul(cos(welle).mul(hoch).mul(WIMPEL * 0.75)))).mul(sign(normalGeometry.x.mul(roh.z).sub(normalGeometry.z.mul(roh.x)).add(1e-6))));
    }); if (!shadow) { if (tiere) weg = weg.ElseIf(sw.greaterThan(0.004).and(istRoss(pat).greaterThan(0.5)), () => rossweht(wp, roh, sw, pat, seed, fahrt, iB.w, dreh)); weg.ElseIf(sw.greaterThan(0.004), () => {
      // Rock, Kragen, Gugel, Mantel: der Saum pendelt als Ganzes und blaeht sich nur nach aussen, so bleibt er vor den Beinen. Schwingt der Knochen aus (Schritt, Hieb), flattert es staerker, am Liegenden kaum
      const neig = float(1).sub(r1.y).clamp(0, 1), regt = min(neig, 0.3).mul(5).add(1).mul(float(1).sub(smoothstep(0.55, 0.85, neig).mul(0.85))), hub = min(sw.mul(0.22), sw.mul(0.06).add(0.013)).mul(regt).mul(iB.w).toVar(), takt = U.time.mul(1.9).add(U.windT.mul(1.5)).add(seed.mul(20)).toVar(), aus = normalize(dreh(vec3(roh.x, 0, roh.z)).add(vec3(1e-4, 0, 0)));
      wp.addAssign(vec3(sin(takt), 0, sin(takt.mul(0.83).add(2))).mul(0.55).add(vec3(U.wind.x, 0, U.wind.y).mul(U.wind.z.mul(0.35))).mul(hub)); wp.addAssign(aus.mul(sin(ph).mul(0.5).add(0.5)).mul(hub.mul(0.9)));
    }); } }
    return shadow ? wp.add(U.sunDir.mul(LIFT)) : wp;
  })();
  m.positionNode = place(false); m.castShadowPositionNode = place(true);

  // ---- Farben ----
  const wurf = k => k.equal(int(CLS.HORSEP)).select(float(CLS.HORSE), k.toFloat()); // die Maehne zieht denselben Platz wie das Fell, die Listen sind Paare
  const pal = k => textureLoad(tex, ivec2(k.mul(16).add(floor(fract(seed.mul(7.13).add(wurf(k).mul(0.377))).mul(16)).toInt()), int(0))).rgb;
  // Tuch der Truppen in den Farben ihrer Partei: helles, mittleres und dunkles Tuch bekommt je einen Ton. Herrschaftsfarbe, Haut, Metall, Leder, Schild und Fahne bleiben
  const tuch = Fn(() => {
    const l = ax.x.mul(255).add(0.5).floor().toVar(), b = sk.x.mul(255); l.assign(l.mod(ROCK));
    const hell = dot(col.rgb, vec3(0.3, 0.59, 0.11)), bunt = max(col.r, max(col.g, col.b)).sub(min(col.r, min(col.g, col.b))).greaterThan(0.17).and(hell.lessThan(0.58)), k = sk.w.mul(255), frei = step(k, 0.5).add(step(CLS.CLOTH - 0.5, k).mul(step(k, CLS.CLOTH2 + 0.5))), ton = select(k.greaterThan(CLS.CLOTH2 - 0.5), float(2), select(k.greaterThan(CLS.CLOTH - 0.5), float(0), select(hell.greaterThan(0.58), float(0), select(bunt.or(hell.greaterThan(0.43)), float(1), float(2)))));
    const an = step(0.5, partei).mul(step(0.5, l)).mul(step(l, 4.5)).mul(step(ax.y, 0.5)).mul(frei).mul(max(ross, float(1).sub(step(B.HND - 0.5, b).mul(step(b, B.WS + 0.5))))); // Knochen der Haende und Waffen: Schild und Fahne
    return vec4(PARTEI.element(partei.sub(1).max(0).mul(3).add(ton).add(0.5).toInt()), an.mul(select(k.greaterThan(0.5), float(0.84), float(0.90)))); // bunt gemischte Kittel behalten etwas Eigenes
  })();
  const herr = mix(iC.rgb, vec3(dot(iC.rgb, vec3(0.3, 0.59, 0.11))), 0.06); // Herrschaftsfarbe einen Hauch matter: unter der Tagesbelichtung bleibt Krapprot sonst nicht unter 60 Prozent Saettigung
  // Eigenart je Mann: jedes Stueck Tuch und Leder hat seinen eigenen Faerbekessel und sein eigenes Alter. Kopf, Leib und Beine werden getrennt gewuerfelt. Die Herrschaftsfarbe streut nur in Helligkeit und Kraft, im Farbton kaum: Freund und Feind bleiben getrennt
  // Eisen: blank gescheuert oder geschwaerzt (derselbe Wurf wie vZ.x unten), dazu braun oder blau angelaufen
  const metallton = l => { const blank = fract(seed.mul(17.31)), st = step(6.5, l).mul(step(l, 8.5)), me = step(5.5, l).mul(step(l, 8.5)); return mix(float(1), mix(float(0.70), float(1.60), blank.mul(blank)), st).mul(mix(vec3(1), mix(vec3(1.10, 1, 0.88), vec3(0.92, 1, 1.12), fract(seed.mul(93.13))), me.mul(0.8))); };
  const hf = voll && leute ? herrschaft(ax.y, ax.x.mul(255).add(0.5).floor(), sk.x.mul(255), seed) : ax.y; // wo dieser Mann die Herrschaftsfarbe traegt (fernbild.js)
  const eigen = farbe => { if (!voll) return farbe; return Fn(() => {
    const c = farbe.toVar(), l = ax.x.mul(255).add(0.5).floor().mod(ROCK), b = sk.x.mul(255), an = step(0.5, l).mul(step(l, 5.5)).mul(step(sk.w.mul(255), CLS.CLOTH2 + 0.5)), stueck = step(B.THL - 0.5, b).mul(step(b, B.FTR + 0.5)).mul(0.37).add(step(B.HEAD - 0.5, b).mul(step(b, B.HEAD + 0.5)).mul(0.61)).add(geraet.mul(0.23)), z1 = fract(seed.mul(23.7).add(stueck)), z2 = fract(seed.mul(61.3).add(stueck.mul(2.3))), z3 = fract(seed.mul(37.9).add(stueck.mul(3.1)));
    if (leute) mannesfarbe(c, seed, an, hf, step(5.5, l).mul(step(l, 8.5)), b, hf.sub(ax.y)); // von weitem traegt jeder sein eigenes Hell und Dunkel (fernbild.js)
    const g = dot(c, vec3(0.3, 0.59, 0.11)), wert = mix(mix(float(0.60), float(1.24), z1), mix(float(0.76), float(1.42), z1), hf).mul(mix(smoothstep(0.05, 0.80, positionGeometry.y).mul(0.34).add(0.76), float(0.74), geraet)), ton = z2.sub(0.5).mul(mix(float(0.32), float(0.10), hf)); // nach unten hin dunkler: so steht die Figur auch von weitem auf dem Boden
    return mix(c, mix(c, vec3(1.03, 1, 0.94).mul(g), z3.mul(mix(float(0.40), float(0.24), hf))).mul(wert).mul(vec3(ton.add(1), 1, float(1).sub(ton))), an).mul(float(1).sub(geraet.mul(step(10.5, l)).mul(step(l, 11.5)).mul(z1.mul(0.35).add(0.12)))).mul(metallton(l)); // Schaefte vom Handschweiss dunkel
  })(); };
  const alb1 = varying(eigen(mix(col.rgb.mul(col.rgb).mul(mix(leute ? pal(cls) : mix(pal(cls), vec3(1), istTier(pat).add(istVieh(pat)).mul(voll)), herr, hf)), tuch.xyz, tuch.w))), alb2 = leute ? null : varying(col.rgb.mul(col.rgb).mul(pal(cls.add(1))));
  const vM = varying(vec4(ax.x.mul(255), col.w, pat, iD.x)), vL = varying(vec4(positionGeometry.add(vec3(0, step(B.HND - 0.5, sk.x.mul(255)).mul(step(sk.x.mul(255), B.HND + 0.5)).mul(0.5), 0)), seed)) /* Was er vor sich trägt, hat seinen Nullpunkt in der Hand, nicht am Boden: Ohne den Zuschlag bekommt es den Schlamm vom Saum ab */, vW = varying(vec2(iD.w, fahrt)), vTier = leute ? float(0) : istTier(vM.z).add(istVieh(vM.z).mul(1.25)), vKind = voll && tiere ? tieralter(iB.w) : float(0), vE = varying(vec4(cls.equal(int(CLS.SKIN)).select(float(1), float(0)), hf, geraet, geraet.mul(step(ax.z, 0.01)))), vSkin = vE.x, vT = vE.y; // Haut, Herrschaftsfarbe, Waffe oder Schild, davon ohne Wimpel
  // ---- Stoff: Relief, Rauheit, Metall und Flecken kommen aus dem Stapel (stoffstapel.js), die Zuordnung aus zuordnen.js ----
  const roh = vM.x.add(0.5).floor().toVar(), kragen = step(KRAGEN - 0.5, roh), aermel = step(AERMEL - 0.5, roh).sub(kragen), rock = step(ROCK - 0.5, roh).sub(kragen).sub(aermel), lay = roh.mod(ROCK), stein = step(STEIN - 0.5, lay), glut = step(GLUT - 0.5, lay).mul(float(1).sub(stein)), stoff = lay.min(11).mul(float(1).sub(stein)), ao = clamp(vM.y, 0, 1), /* an Kanten rechnet die Kantenglättung über das Dreieck hinaus: Ungedeckelt wird aus Schatten Licht, und an Gesicht und Händen glüht ein Bildpunkt */ T = fern ? stoffProbeFern(uv(), stoff) : stoffProbe(uv(), stoff), ist = (...L) => L.map(l => step(l - 0.5, stoff).mul(step(stoff, l + 0.5))).reduce((a, b) => a.add(b)), metall = T.metall.mul(float(1).sub(glut)).toVar(), blech = ist(6, 7, 8), stahl = ist(7, 8), leder = ist(5), tuecher = ist(1, 2, 3, 4), dinge = vE.z.mul(voll), schild = vE.w.mul(voll).mul(ist(3));
  const maskenfarbe = uniformArray(STOFFWERTE.map(w => new THREE.Vector3(...lin(w.maske)))).element(stoff.toInt()), h1 = fract(seed.mul(17.31)), h2 = fract(seed.mul(41.77)), h3 = fract(seed.mul(93.13)), vZ = varying(vec4(h1, h2, h3, seed.mul(57.3)));
  // Korn und Flecken am Koerper, einmal gelesen und mehrfach gebraucht: Koernung im Stein, Dellen und Rost im Metall, Abrieb am Schild
  const korn2 = texture(noiseTex, vec2(vL.x.add(vL.z.mul(0.6)).mul(3.1).add(vL.w.mul(voll ? 7.3 : 1)), vL.y.add(vL.z.mul(0.5)).mul(3.1).add(voll ? vZ.y : 0))).toVar();
  const weit = length(dFdx(vL.xyz)).max(length(dFdy(vL.xyz))).toVar(); // so viele Einheiten deckt ein Bildpunkt
  // Falten im Tuch der alten Netze, als Hoehe in Einheiten: der Rock faellt in grossen Bahnen aus dem Guertel, Aermel und Hosen werfen Querfalten. Aus der Ferne verschwinden sie, bevor sie flimmern
  const falte = fern ? float(0) : Fn(() => {
    const p = vL.xyz, nah = float(1).sub(smoothstep(0.010, 0.026, weit)).toConst(), fern = voll ? float(1).sub(smoothstep(0.022, 0.048, weit)).toConst() : float(0);
    const out = (voll ? stahl.mul(korn2.r.sub(0.5)).mul(mix(float(0.018), float(0.007), vZ.x)).mul(nah) : float(0)).toVar();
    if (voll) {
      const ab = length(p.xz), wimp = vE.z.sub(vE.w).mul(step(0.5, vT));
      If(wimp.greaterThan(0.001), () => { out.addAssign(sin(wimpelwelle(ab, vL.w)).mul(wimp).mul(smoothstep(0.01, 0.10, ab)).mul(0.0075)); });
    }
    const hatDecke = voll && tiere ? vM.z.greaterThan(6.5).and(vM.z.lessThan(7.5)).and(fern.greaterThan(0.001)) : null;
    const hatStoff = rock.add(kragen).add(aermel).greaterThan(0.5).and(voll ? nah.greaterThan(0.001).or(fern.greaterThan(0.001)) : nah.greaterThan(0.001));
    If(hatDecke ? hatStoff.or(hatDecke) : hatStoff, () => {
      const wolke = texture(noiseTex, mix(vec2(p.x.mul(0.9), p.y.mul(0.5).add(p.z.mul(0.9))), vec2(p.y.mul(1.25).add(p.x.mul(0.45)), p.z.sub(p.x).mul(0.5)), aermel).add(vec2(vZ.w, 0))).level(0), a = atan(p.x, p.z), g = wolke.r.mul(6).add(vZ.x.mul(6.28)), quer = wolke.g.sub(0.5); // Ein Stoff ist entweder Aermel oder Bahn, also genuegt eine Abfrage
      const bahn = sin(a.mul(8).add(g)).add(sin(a.mul(15).sub(g.mul(1.4))).mul(0.45)).mul(0.0050).mul(smoothstep(0.55, 0.28, p.y)), bund = sin(a.mul(27).add(g)).mul(0.0014).mul(smoothstep(0.38, 0.52, p.y));
      if (!voll) out.assign(rock.mul(bahn.add(bund)).add(aermel.mul(quer).mul(0.0075)).mul(nah));
      else {
        // Der Kragen faellt in weiten Falten vom Hals ueber die Schultern. Grosse Falten bleiben laenger stehen als feine, in Helmen und Platten sitzen Dellen
        const wurf = sin(a.mul(6).add(g.mul(0.8))).add(sin(a.mul(11).sub(g.mul(1.2))).mul(0.55)).mul(0.0068).mul(smoothstep(0.82, 0.745, p.y));
        const decke = float(0).toVar(); if (tiere) If(hatDecke, () => { decke.assign(deckenfalte(p, wolke.r, vZ.x, vW.y)); });
        out.addAssign(rock.mul(bahn).add(kragen.mul(wurf)).add(decke).mul(fern).add(rock.mul(bund).add(aermel.mul(quer).mul(0.0075)).mul(nah)));
      }
    });
    return out;
  })().toVar();
  const normale = fern ? normalView : Fn(() => { // Relief auf die Normale aus dem Stoffstapel legen
    const det = dot(T.px, T.r1); return normalize(abs(det).mul(T.normale).sub(sign(det).mul(T.r1.mul(dFdx(falte)).add(T.r2.mul(dFdy(falte))))));
  })();
  // Eine Abfrage fuer Schmutz, Flecken und Fellzeichnung: gescheckte Tiere lesen an der Stelle ihrer Zeichnung, alle anderen an der ihrer Flecken
  const fleck = vec2(vL.x.add(vL.z.mul(0.7)).mul(1.9).add(vZ.w), vL.y.mul(1.9).add(vZ.x.mul(7))), wolken = texture(noiseTex, leute ? fleck : mix(fleck, vec2(vL.z.mul(0.62).add(vL.x.mul(0.35)).add(vL.w.mul(3.7)), vL.y.mul(0.62).add(vL.w.mul(9.1))), step(0.5, vM.z).mul(step(vM.z, 4.5)))).toVar();
  // Tragespuren je Figur, x = Schmutz von unten (Schlamm bis Kniehoehe), y = ausgeblichen von oben (Schultern, Hut), z = Flecken. Alles aus dem Zufallswert, keine zwei gleich
  const spur = Fn(() => {
    const p = vL.xyz, g = wolken, k = vZ.y.mul(0.5).add(0.5).mul(float(1).sub(vT.mul(0.6)));
    const unten = smoothstep(0.34, 0.06, p.y.add(g.r.sub(0.5).mul(0.26))).mul(k).mul(float(1).sub(dinge)).mul(float(1).sub(vTier.mul(0.72))), oben = smoothstep(0.35, 0.9, normalWorldGeometry.y).mul(smoothstep(0.45, 0.75, p.y)).mul(vZ.z.mul(0.7).add(0.3));
    return vec3(unten, oben, g.g.sub(0.5).add(g.b.sub(0.5).mul(0.5)));
  })().toVar();
  const SCHLAMM = vec3(...lin('#4a3f30'));
  // Schwarz bleibt Schwarz: auf dunklem, farblosem Tuch und Anstrich (Ordenskreuz) hellen Schmutz und Sonne sonst auf und machen es braun. Nur am Saum bleibt etwas Staub. Leder, Metall und Haut altern wie bisher
  const hoch = max(alb1.r, max(alb1.g, alb1.b)), satt = hoch.sub(min(alb1.r, min(alb1.g, alb1.b))).div(hoch.add(0.0001)), schwarz = smoothstep(0.058, 0.030, hoch).mul(smoothstep(0.62, 0.42, satt)).mul(float(1).sub(vSkin)).mul(float(1).sub(blech)).mul(float(1).sub(leder)).toVar(), rein = float(1).sub(schwarz.mul(0.92));
  // Ansicht aus der Spielkamera (Abstand 46 bis 62): Eine Figur ist dort kaum vierzig Bildpunkte hoch, Falten und Flecken sind weg. Dann traegt die Helligkeit die Form: Helm und Schultern hell, Rock mittel, Beine dunkel,
  // der Umriss dunkler als die Flaeche, damit sich Leute voneinander und vom Gras loesen. Alles als Farbe unter dem echten Licht, nichts leuchtet
  const weite = smoothstep(20, 44, positionView.z.negate()).toVar(), lesbar = a => {
    const y = vL.y, bein = smoothstep(0.31, 0.27, y), rumpf = smoothstep(0.60, 0.70, y), oben = smoothstep(0.30, 0.90, normalWorldGeometry.y).mul(smoothstep(0.64, 0.74, y)), teil = mix(mix(float(1.34), float(1.12), vT), float(0.58), bein).add(oben.mul(mix(float(0.30), float(0.16), vT))).add(blech.mul(rumpf).mul(oben).mul(0.75)), kante = pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 2);
    a.assign(max(mix(a, mix(vec3(dot(a, vec3(0.3, 0.59, 0.11))), a, 1.38), weite.mul(vT)), 0)); // die Herrschaftsfarbe kraeftiger, denn heller allein wird sie nur blass
    a.mulAssign(mix(float(1), mix(teil, float(1.12), dinge), weite.mul(float(1).sub(vSkin)).mul(tuecher.add(blech).add(leder)))); a.mulAssign(float(1).sub(kante.mul(weite).mul(0.62)));
  };
  // Was der Dienst aus Tuch, Farbe und Eisen macht. Rost geht auch in Metall und Rauheit
  const scharf = float(1).sub(smoothstep(0.012, 0.030, weit)).toVar(), /* harte kleine Flecken nur, solange ein Bildpunkt kleiner ist als sie, sonst flimmern sie */ rost = stahl.mul(voll).mul(scharf.mul(0.7).add(0.3)).mul(smoothstep(mix(float(0.50), float(0.72), vZ.x), mix(float(0.66), float(0.80), vZ.x), korn2.r.mul(0.7).add(korn2.g.mul(0.3)))).toVar();
  const alter = a => {
    const y = vL.y, w = korn2.r.sub(0.5), g = dot(a, vec3(0.3, 0.59, 0.11)).toVar(), leib = tuecher.mul(float(1).sub(dinge));
    a.assign(mix(a, mix(a, vec3(1.05, 1, 0.92).mul(g), mix(float(0.30), float(0.14), vT)).mul(mix(float(1.30), float(1.20), vT)), spur.y.mul(rein).mul(leib).mul(w.mul(1.6).add(0.75)).clamp(0, 1)));                          // Schultern von Sonne und Regen verschossen, fleckig
    a.mulAssign(mix(float(1), float(0.70), kragen.mul(smoothstep(0.745, 0.705, y.add(w.mul(0.05))))));                                                                // speckiger Rand am Kragen
    a.assign(mix(a, SCHLAMM.mul(1.25), smoothstep(0.50, 0.25, y.add(w.mul(0.34))).mul(leib).mul(rein).mul(mix(float(0.18), float(0.62), vZ.y)).mul(float(1).sub(vT.mul(0.60))))); // vom Saum zieht der Dreck hoch
    a.mulAssign(leib.mul(w).mul(0.55).add(1).mul(smoothstep(0.010, 0.034, weit).mul(leib).mul(0.30).add(1)));                                                                                                                       // ungleich gefaerbt, Schweiss und Regen. Von weitem mitteln sich Falten und Schmutz zu Grau, dort das Tuch heller
    if (!fern) a.assign(mix(a, vec3(...lin('#8b7757')).mul(w.add(0.9)), schild.mul(smoothstep(0.62, 0.68, korn2.g.mul(0.62).add(korn2.r.mul(0.30)).add(smoothstep(0.05, 0.14, abs(vL.x)).mul(0.05)).add(vZ.z.mul(0.06)))).mul(scharf).mul(0.7))); // Farbe vom Schild geplatzt
    a.assign(mix(a, vec3(...lin('#5c3a26')).mul(w.add(1)), rost.mul(0.6))); lesbar(a);
  };
  const base = Fn(() => {
    if (!fest) { const korn = interleavedGradientNoise(screenCoordinate.xy).toVar(); vM.w.lessThan(0.996).and(korn.greaterThan(vM.w)).discard(); // Ausblenden als feines Punktraster
    vW.x.greaterThan(0.001).and(korn.greaterThan(vW.x)).or(vW.x.lessThan(-0.001).and(korn.lessThanEqual(vW.x.negate()))).discard(); } // Stufenwechsel: beide Netze teilen sich die Bildpunkte
    const p = vL.xyz, sd = vL.w, a = alb1.toVar();
    // Fell: 1 Flecken, 2 Streifen, 3 dunkler Ruecken, 4 Band ums Schwein (jedes zweite)
    const n = wolken, pa = vM.z;
    if (tiere) If(pa.greaterThan(0.5).and(pa.lessThan(4.5)), () => { // nur gescheckte Tiere rechnen ihre Zeichnung aus
      const patch = smoothstep(0.10, 0.17, sin(p.z.mul(8.2).add(sd.mul(41)).add(p.x.mul(3))).add(sin(p.y.mul(9.5).add(p.x.mul(6)).add(sd.mul(73)).add(sin(p.z.mul(5)).mul(1.4)))).add(n.r.sub(0.5).mul(3.2))), stripe = smoothstep(0.1, 0.5, sin(p.z.mul(95).add(n.g.mul(9)))), saddle = smoothstep(-0.03, 0.05, normalWorldGeometry.y.sub(0.25).add(n.g.sub(0.5).mul(0.6)));
      const band = smoothstep(-0.006, 0.006, p.y.sub(0.23).mul(0.35).add(0.058).sub(abs(p.z.add(0.035))).add(n.r.sub(0.5).mul(0.07))).mul(step(0.5, fract(sd.mul(5.77))));
      a.assign(mix(a, alb2, step(0.5, pa).mul(step(pa, 1.5)).mul(patch).add(step(1.5, pa).mul(step(pa, 2.5)).mul(stripe)).add(step(2.5, pa).mul(step(pa, 3.5)).mul(saddle)).add(step(3.5, pa).mul(step(pa, 4.5)).mul(band))));
    });
    if (voll && tiere) If(pa.greaterThan(4.5).and(pa.lessThan(7.5)), () => rossfarbe(a, p, pa, sd, n, korn2, weit, vT, SCHLAMM)); // Pferde: Fell, Abzeichen und Decken (ross-fell.js)
    if (voll && tiere) If(pa.greaterThan(15.5), () => tierfarbe(a, p, pa, sd, n, korn2, weit, vKind)); // Vieh, Wild, Hunde, Gefluegel (tier-fell.js)
    const nackt = float(1).sub(vSkin);
    a.mulAssign(clamp(korn2.r.sub(0.5).mul(0.35).add(korn2.b.sub(0.5).mul(0.2)), -0.14, 0.14).mul(stein).add(1)); // Koernung und Flecken im Stein
    a.mulAssign(T.hell.mul(spur.z.mul(0.16).add(1))); a.mulAssign(clamp(falte.mul(voll ? 42 : 30), voll ? -0.36 : -0.22, voll ? 0.12 : 0.08).add(1)); // Faltentaeler dunkler
    a.mulAssign(vec3(vZ.x, vZ.y, vZ.z).sub(0.5).mul(0.05).add(vZ.z.sub(0.5).mul(0.09)).mul(nackt).add(1)); a.mulAssign(voll ? mix(mix(float(1), ao, 0.55), ao.mul(ao).mul(0.35).add(ao.mul(0.65)).mul(0.86).add(0.22), tuecher.add(leder).add(blech)) : mix(float(1), ao, 0.55)); // jede Figur weicht um hoechstens sechs Prozent ab
    a.assign(mix(a, vec3(0.88, 1.0, 1.16).mul(dot(a, vec3(0.3, 0.59, 0.11))).mul(0.6), schwarz.mul(0.9))); // Russ und Eisengallus: tief und farblos, leicht kuehl gegen die warme Sonne
    const grau = dot(a, vec3(0.3, 0.59, 0.11)); a.assign(mix(a, mix(a, vec3(grau), 0.35).mul(1.07), spur.y.mul(rein).mul(nackt).mul(float(1).sub(blech)).mul(0.8)));
    if (voll) alter(a);  // Sonne und Regen bleichen Schultern und Huete
    a.assign(mix(a, maskenfarbe, T.maske.mul(rein).mul(mix(float(0.35), float(0.9), vZ.y)).mul(float(1).sub(vT.mul(0.6))).mul(mix(float(1), float(0.3), vSkin))));                                   // Schmutz im Gewebe, Rost in Tiefen, Abrieb am Leder
    a.assign(mix(a, SCHLAMM.mul(spur.z.mul(0.5).add(1)), spur.x.mul(0.95).mul(float(1).sub(schwarz.mul(0.7))).mul(float(1).sub(glut)))); a.assign(mix(a, alb1, glut));
    a.mulAssign(mix(float(1), float(0.78), U.wet.mul(float(1).sub(U.snow)).mul(float(1).sub(vSkin))));
    // Schneestaub auf Hueten und Schultern
    a.assign(mix(a, vec3(0.80, 0.86, 0.95), smoothstep(0.62, 0.95, normalWorldGeometry.y.add(n.g.sub(0.5).mul(0.3))).mul(U.snow).mul(0.28).mul(float(1).sub(vSkin))));
    return a;
  })().toVar();
  m.colorNode = base; m.aoNode = ao; m.normalNode = normale;
  const matt = spur.x.mul(0.85), nass = U.wet.mul(float(1).sub(U.snow)).mul(0.3);
  m.roughnessNode = clamp(mix(mix(voll ? T.rauheit.sub(vTier.mul(0.10)).add(stahl.mul(vZ.x.sub(0.5)).mul(-0.24)).add(rost.mul(0.35)) : T.rauheit, float(0.93), stein).add(spur.z.mul(blech.add(leder)).mul(0.14)), float(0.95), matt).sub(nass), 0.2, 1); m.metalnessNode = max(metall.mul(float(1).sub(matt)).mul(float(1).sub(rost.mul(0.7))), schwarz.mul(0.7)); // Schwarz: als Metall gerechnet faellt der groesste Teil des Grundglanzes von vier Prozent weg, der es sonst braun macht

  // ---- Lichtkante nur im Gegenlicht (docs/KUNST.md, Abschnitt 3: kein dauerhafter Leuchtrand), Glut leuchtet. Den Himmel im Metall liefert atmos.js ----
  m.emissiveNode = Fn(() => {
    const n = normalView, f = pow(float(1).sub(clamp(dot(n, positionViewDirection), 0, 1)), 3), vd = normalize(positionWorld.sub(cameraPosition)), back = pow(max(dot(vec3(vd.x, 0, vd.z), U.sunDir), 0), 1.5);
    const day = float(1).sub(U.night), rim = U.sunCol.mul(0.25).mul(day).add(vec3(0.20, 0.28, 0.50).mul(0.28).mul(U.night)).mul(back);
    const nw = normalWorldGeometry, up = nw.y.mul(0.5).add(0.5);
    const fl = sin(U.time.mul(9).add(vL.w.mul(40))).mul(0.12).add(1);
    return rim.mul(f).mul(up.mul(0.75).add(0.25)).mul(base.mul(0.8).add(0.06)).mul(float(1).sub(metall.mul(0.5))).add(base.mul(vec3(0.10, 0.13, 0.22)).mul(U.night)).add(alb1.mul(glut).mul(2.6).mul(fl));
  })();
  m.receivedShadowPositionNode = positionWorld.add(U.sunDir.mul(LIFT)); m.receivedShadowNode = shadowWithClouds; return m;
}
