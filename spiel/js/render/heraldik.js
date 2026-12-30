// Heraldik: das Wappen des Bauherrn auf Fahnen, Torbannern und Schilden seiner Burg. Damit man aus der Spielkamera sieht, wessen Mauern das sind, nicht nur, welche Farbe sie haben.
//   new Heraldik(scene, world)     malt die Tücher aller Parteien mit Wappen (player.arms) auf eine gemeinsame Tafel
//   update(buildings)              einmal je Bild nach BuildingView.update(): legt die Tafel über jedes sichtbare Tuch
// Die Orte kommen aus den Modellen: fahne(), banner() und wappen() in models/burg.js melden je einen Ankerpunkt „tuch“ { k: 'fahne' | 'banner' | 'schild', l oder w, h, ry }. Fehlt er, bleibt das Tuch einfarbig wie bisher.
// Drei Zeichenaufrufe für alles zusammen. Das Wehen rechnet dieselbe Formel wie das Tuch darunter (wehen() in material.js), sonst liefe das Bild dem Stoff davon.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, attribute, positionGeometry, texture, vec2, vec3, float, sin, cos, varying, normalLocal, normalize, mix } from '../../lib/three.tsl.js';
import { shadowWithClouds } from './atmos.js';
import { wehen, tuchlicht, FRANSE } from './fahnentuch.js';
import { TEAM } from '../data/teams.js';
import { arms, figur } from '../ui/art/arms.js';
import { mix as misch, contrast, svg, p as pfad, l as linie, c as kreis, g as gruppe } from '../ui/art/pinsel.js';

const RAND = 8, ZEILE = 160, BREIT = 512;
const FELD = { fahne: [0, 0, 256, 144], banner: [256, 0, 112, 160], schild: [368, 0, 144, 160] }; // je Partei eine Zeile auf der Tafel
// Tower flags are separate meshes. Their local wind phase starts at the pole, even on an offset anchor.
const TURM = { k: 'fahne', l: 1.75, h: 0.918, ry: 0, oben: 2.6254, phase: 0 }; // Fahne am Mast der Türme: bewegliches Teil, meldet sich nicht selbst (fahne(k, 0, 0, 0, 2.4, 1.25, 0.68) in burg.js)
// The large bastion uses a taller pole and a wider cloth (towerGr in models/burg.js).
const bastionFlag = { ...TURM, l: 1.96, h: 1.053, oben: 2.8659 };
const { cos: cs, sin: sn, min } = Math;

// ---------- Malen ----------
const dunkel = '#24160e', leinen = '#e3d3ab', tuch = f => misch(f, '#4a3526', 0.08);
const rechteck = (x, y, b, h, f) => pfad(`M${x} ${y}h${b}v${h}h-${b}Z`, f);
// Teilungen in Hundertsteln der ganzen Bahn. Das lange Ordenskreuz
// sitzt näher am Mast und behält auf der Fahne zwei gleich starke Arme.
const TEIL = {
  geteilt: 'M0 0H100V50H0Z',
  pale: 'M29 0H71V100H29Z',
  fess: 'M0 30H100V66H0Z',
  binde: 'M0 37H100V69H0Z',
  chief: 'M0 0H100V30H0Z',
  bend: 'M0 0H30L100 70V100H70L0 30Z',
  chevron: 'M0 72L50 18L100 72V100L50 52L0 100Z',
  quarter: 'M50 0H100V50H50ZM0 50H50V100H0Z',
  saltire: 'M0 0H20L100 80V100H80L0 20ZM80 0H100V20L20 100H0V80Z',
  kreuz: 'M39 0H61V100H39ZM0 41H100V59H0Z',
  barry: 'M0 12.5H100V25H0ZM0 37.5H100V50H0ZM0 62.5H100V75H0ZM0 87.5H100V100H0Z',
};
// Die ganze Bahn trägt die Teilung. Die Figur sitzt auf der besser lesbaren
// Tinktur, wie beim Schild im Menü. Danzigs Kreuze gehören je in eine Hälfte.
function platz(d, bild, breit) {
  switch (d) {
    case 'pale': return bild ? [0.5, 0.5, breit ? 0.74 : 0.37] : [0.16, 0.5, breit ? 0.46 : 0.21];
    case 'chief': return bild ? [0.5, 0.15, 0.26] : [0.5, 0.64, 0.62];
    case 'fess': return bild ? [0.5, 0.48, 0.32] : [0.5, 0.83, 0.28];
    case 'binde': return bild ? [0.5, 0.53, 0.29] : [0.5, 0.19, 0.29];
    case 'quarter': return [bild ? 0.74 : 0.26, 0.25, 0.41];
    case 'geteilt': return [0.5, bild ? 0.25 : 0.75, 0.44];
    case 'bend': return bild ? [0.5, 0.5, 0.38] : [0.74, 0.24, 0.36];
    case 'chevron': return bild ? [0.5, 0.39, 0.32] : [0.5, 0.76, 0.38];
    case 'saltire': return bild ? [0.5, 0.5, 0.42] : [0.5, 0.17, 0.28];
    case 'kreuz': return bild ? [breit ? 0.33 : 0.5, 0.5, 0.3] : [breit ? 0.68 : 0.23, 0.21, 0.28];
    default: return [breit && d === 'plain' ? 0.37 : 0.5, 0.5, breit ? 0.86 : 0.78];
  }
}
// Adler und Reiter brauchen die Breite für Schwingen und Vorderläufe.
// Ihre Krone bzw. Schwertspitze reichen über das übliche Figurenfeld hinaus.
const MASS = { adler: [1.18, 0.78], reiter: [1.11, 0.91], loewe: [1, 0.76], loewe2: [1, 0.76], fels: [1, 0.76], engel: [1, 0.79], kerbholz: [1.22, 1] };
function feld(w, b, h) {
  const breit = b > h, a = tuch(w.a), z = tuch(w.b || '#ecdfc4'), f = tuch(w.c || '#d9a441');
  const d = Object.hasOwn(TEIL, w.div) ? w.div : 'plain';
  const teil = breit && d === 'kreuz' ? 'M27 0H39V100H27ZM0 38H100V62H0Z' : TEIL[d];
  const grund = rechteck(0, 0, b, h, a) + (teil ? pfad(teil, z, { transform: `scale(${b / 100} ${h / 100})` }) : '');
  if (!w.charge) return grund;
  const paar = d === 'geteilt' && w.charge === 'kreuzpaar';
  const auf = teil && d !== 'barry' && contrast(f, z) > contrast(f, a) * 1.02;
  const [x, y, k] = paar ? [breit ? 0.37 : 0.5, 0.51, 0.86] : platz(d, auf, breit);
  const [quer, hoch] = Object.hasOwn(MASS, w.charge) ? MASS[w.charge] : [1, 1];
  const s = (paar ? h : min(b, h)) * k / 100;
  const f2 = w.c2 ? tuch(w.c2) : w.charge === 'kreuzpaar' && f === a ? z : undefined;
  const zeichen = figur(w.charge, 0, 0, s, f, f2, w.krone);
  // Bei ähnlichen Tinkturen bekommt die Figur eine schmale Unterlage.
  // Auch eine schwarze Kelle auf Schwarz behält die gewählte Farbe.
  let unterlage = '';
  if (!paar && contrast(f, auf ? z : a) < 2.2) {
    const rand = contrast(f, leinen) > contrast(f, dunkel) ? leinen : dunkel;
    // Das Rad besteht fast nur aus Linien. Sein Besatz muss über Felge und Speichen reichen.
    unterlage = `<style>#besatz path {stroke:${rand};stroke-width:12;stroke-linejoin:round} #besatz path[fill="none"] {stroke-width:20}</style>` +
      gruppe(zeichen, { id: 'besatz' });
  }
  return grund + gruppe(unterlage + zeichen, {
    transform: `translate(${b * x} ${h * y}) scale(${breit && d === 'plain' ? quer : 1} ${breit ? hoch : 1})`,
  });
}
// Köperbindung, Saum und Naht werden einmal mit dem Wappen gerastert.
// Beim Verkleinern verschwinden erst die Fäden, dann die Naht.
function saum(b, h) {
  const rand = `M4 4H${b - 4}V${h - 4}H4Z`;
  return `<defs><pattern id="garn" width="4" height="4" patternUnits="userSpaceOnUse">${linie('M0 3L3 0M3 4L4 3', dunkel, 1.2, { opacity: 0.13 })}${linie('M0 1L1 0M1 4L4 1', leinen, 1, { opacity: 0.09 })}</pattern></defs>` +
    rechteck(0, 0, b, h, 'url(#garn)') + linie(rand, dunkel, 7, { opacity: 0.23 }) +
    linie(rand, leinen, 1.35, { 'stroke-dasharray': '2.7 3.2', opacity: 0.64 });
}
const blatt = (b, h, innen) => svg(`0 0 ${b} ${h}`, b * 2, h * 2, innen);
function fahne(w, farbe) {
  // Auf dem ledigen Feld enden zwei zugeschnittene Zungen in der
  // Heeresfarbe. Geteilte Wappen laufen dagegen bis an die Webkante.
  const schnitt = 'M261 0Q239 25 201 31Q232 39 239 64Q232 89 201 97Q239 103 261 128Z';
  const borte = !Object.hasOwn(TEIL, w.div)
    ? pfad(schnitt, farbe, { stroke: dunkel, 'stroke-width': 12, 'stroke-opacity': 0.45, 'stroke-linejoin': 'round' }) +
      pfad(schnitt, farbe, { stroke: tuch(w.c2 || w.c || w.b || leinen), 'stroke-width': 7, 'stroke-linejoin': 'round' })
    : w.div === 'kreuz' ? '' : rechteck(244, 0, 12, 128, farbe);
  const mast = rechteck(0, 0, 11, 128, farbe) + linie('M11 0V128', dunkel, 2, { opacity: 0.5 });
  const zug = 'M10 1Q37 17 95 26Q36 14 10 14ZM10 117Q31 114 66 101Q21 124 10 127Z';
  return blatt(256, 128, feld(w, 256, 128) + borte + mast + pfad(zug, dunkel, { opacity: 0.18 }) + saum(256, 128));
}
function banner(w, farbe) {
  const band = 'M5 0V155H107V0';
  const falten = 'M9 0Q15 47 10 160L21 160Q14 91 23 0ZM77 0Q92 47 78 160L93 160Q86 85 92 0Z';
  return blatt(112, 160, feld(w, 112, 160) + linie(band, leinen, 16) + linie(band, farbe, 10) +
    pfad(falten, dunkel, { opacity: 0.13 }) + linie('M0 3H112', dunkel, 7, { opacity: 0.35 }) + saum(112, 160));
}

// Bemaltes Holz mit schmalem, vernietetem Beschlag. Das Schildbild selbst
// kommt mitsamt Figurenstellung und Herzschild unverändert aus der Wappenwahl.
function schild(w) {
  const rand = 'M7 7H93V50C93 82 74 103 50 114C26 103 7 82 7 50Z';
  const holz = `<defs><pattern id="holz" width="23" height="120" patternUnits="userSpaceOnUse">${linie('M1 0Q2 46 1 120M3 79Q6 48 4 28M15 0Q11 38 14 69L13 120M18 45V109', dunkel, 0.8, { opacity: 0.16 })}</pattern></defs>`;
  const niet = (x, y) => kreis(x, y, 1.9, '#392e24') + kreis(x, y - 0.35, 1.24, '#c4aa78');
  return blatt(100, 120, arms(w, { size: 100 }) + holz + pfad(rand, 'url(#holz)') +
    linie(rand, '#2b2520', 6.5) + linie(rand, '#635441', 3.2) + linie(rand, '#94805d', 1) +
    niet(8, 8) + niet(92, 8) + niet(8, 53) + niet(92, 53) + niet(50, 113));
}
const bildVon = svg => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Wappenbild')); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });

// ---------- Tücher ----------
// Gitter mit Laufwerten: x = längs 0..1, y = quer 0..1, z = Seite (1 vorn, -1 hinten)
// Teilung wie beim Tuch darunter (sechs Stücke je Fahne, fünf je Banner), sonst sticht es in den Wellen durch
function gitter(nx, ny, seiten) { const P = [], I = []; for (const s of seiten) { const o = P.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P.push(i / nx, j / ny, s); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; s > 0 ? I.push(a, b, d, a, d, c) : I.push(b, a, c, b, c, d); } } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((v, i) => (i % 3 === 2 ? v : 0)), 3)); g.setIndex(I); return g; }
const STRIDE = 12;
class Lage { // eine Sorte Tuch: alle Exemplare in einem Aufruf
  constructor(scene, art, tafel) {
    this.n = 0; this.prevN = -1; this.dirty = true; this.cap = 0; this._range = { start: 0, count: 0 }; const g = this.geo = art === 'fahne' ? gitter(7, 1, [1, -1]) : art === 'banner' ? gitter(1, 5, [1]) : gitter(1, 1, [1]); this.wachs(24);
    const m = this.mat = new THREE.MeshStandardNodeMaterial(), P = positionGeometry, A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), C = attribute('iC', 'vec4'); // A Ort und Drehung, B Maße, Lage auf dem Wehen, C Ausschnitt der Tafel
    m.positionNode = Fn(() => {
      const t = art === 'fahne' ? P.x.mul(7 / 6).min(1 + FRANSE) : P.x, k = P.y, c = cos(A.w), s = sin(A.w), X = art === 'fahne' ? t.mul(B.x) : t.sub(0.5).mul(B.x), Y = art === 'fahne' ? k.sub(0.5).mul(float(1).sub(t.mul(0.32))).mul(B.y).sub(B.y.mul(0.5)) : k.sub(1).mul(B.y), z = P.z.mul(art === 'schild' ? 0.012 : 0.018);
      const p = vec3(A.x.add(X.mul(c)).add(z.mul(s)), A.y.add(Y), A.z.sub(X.mul(s)).add(z.mul(c)));
      const n = vec3(s, 0, c), quer = vec3(c, 0, s.negate());
      if (art === 'schild') {
        normalLocal.assign(normalize(n.add(quer.mul(t.sub(0.5).mul(0.52)))));
        return p;
      }
      const ort = B.z.add(X.mul(B.w));
      if (art === 'fahne') {
        // Licht folgt den Wellen. Sekante durch die beiden Nachbarn auf
        // dem Sechsergitter, nur an den Eckpunkten und auf beiden Seiten.
        const schritt = B.x.div(6), delta = schritt.mul(B.w);
        const links = wehen(ort.sub(delta), t.sub(1 / 6)), rechts = wehen(ort.add(delta), t.add(1 / 6));
        const tangente = quer.mul(schritt.mul(2)).add(rechts.sub(links));
        normalLocal.assign(normalize(vec3(tangente.z.negate(), 0, tangente.x)).mul(P.z));
        return p.add(wehen(ort, t));
      }
      normalLocal.assign(n);
      return p.add(wehen(ort, float(1).sub(k).mul(0.24)));
    })();
    const u = varying(vec2(mix(C.x, C.z, art === 'fahne' ? P.x.mul(7 / 6).min(1) : P.x), mix(C.w, C.y, P.y))), q = texture(tafel, u);
    m.colorNode = q.rgb; m.roughnessNode = float(art === 'schild' ? 0.84 : 1); m.metalnessNode = float(0); m.receivedShadowNode = shadowWithClouds;
    if (art === 'schild') { m.opacityNode = q.a; m.alphaTest = 0.5; }
    else { const fahne = art === 'fahne'; tuchlicht(m, q.rgb, { t: fahne ? P.x.mul(7 / 6).min(1 + FRANSE) : P.x, k: P.y, ort: B.z.add((fahne ? P.x.mul(7 / 6) : P.x.sub(0.5)).mul(B.x).mul(B.w)), seite: P.z, haengt: !fahne }); }
    const e = this.mesh = new THREE.Mesh(g, m); e.name = 'Wappen ' + art; e.frustumCulled = false; e.matrixAutoUpdate = false; e.castShadow = false; e.receiveShadow = true; e.visible = false; scene.add(e); this.scene = scene;
  }
  wachs(cap) { const d = new Float32Array(cap * STRIDE); if (this.d) d.set(this.d); this.d = d; this.cap = cap; this.prevN = -1; this.dirty = true; const b = this.buf = new THREE.InstancedInterleavedBuffer(d, STRIDE, 1); b.setUsage(THREE.DynamicDrawUsage); b.updateRanges = [this._range]; b.clearUpdateRanges = () => {}; for (const [n, o] of [['iA', 0], ['iB', 4], ['iC', 8]]) this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(b, 4, o)); }
  dazu(a0, a1, a2, a3, b0, b1, b2, b3, c0, c1, c2, c3) {
    const n = this.n++; if (n >= this.cap) this.wachs(this.cap * 2); const d = this.d, o = n * STRIDE;
    let dirty = this.dirty || n >= this.prevN, p;
    p = d[o]; d[o] = a0; if (!dirty && d[o] !== p) dirty = true;
    p = d[o + 1]; d[o + 1] = a1; if (!dirty && d[o + 1] !== p) dirty = true;
    p = d[o + 2]; d[o + 2] = a2; if (!dirty && d[o + 2] !== p) dirty = true;
    p = d[o + 3]; d[o + 3] = a3; if (!dirty && d[o + 3] !== p) dirty = true;
    p = d[o + 4]; d[o + 4] = b0; if (!dirty && d[o + 4] !== p) dirty = true;
    p = d[o + 5]; d[o + 5] = b1; if (!dirty && d[o + 5] !== p) dirty = true;
    p = d[o + 6]; d[o + 6] = b2; if (!dirty && d[o + 6] !== p) dirty = true;
    p = d[o + 7]; d[o + 7] = b3; if (!dirty && d[o + 7] !== p) dirty = true;
    p = d[o + 8]; d[o + 8] = c0; if (!dirty && d[o + 8] !== p) dirty = true;
    p = d[o + 9]; d[o + 9] = c1; if (!dirty && d[o + 9] !== p) dirty = true;
    p = d[o + 10]; d[o + 10] = c2; if (!dirty && d[o + 10] !== p) dirty = true;
    p = d[o + 11]; d[o + 11] = c3; if (!dirty && d[o + 11] !== p) dirty = true;
    this.dirty = dirty;
  }
  fertig() { const n = this.n; this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n && (this.dirty || n !== this.prevN)) { this._range.count = n * STRIDE; this.buf.needsUpdate = true; } this.prevN = n; this.dirty = false; }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

// Hängt ein Banner vor dem Schild (Großes Torhaus), bleibt der Schild Stein: zweimal dasselbe Wappen übereinander sieht aus wie ein Versehen
const ohneDoppel = L => L.filter(s => s.k !== 'schild' || !L.some(b => b.k === 'banner' && Math.abs(b.x - s.x) < 0.6 && Math.abs(b.ry - s.ry) < 0.3 && Math.abs(b.y - s.y) < 2.2));

export class Heraldik {
  constructor(scene, world) {
    this.world = world; this.L = {}; const P = this.P = world.pl.filter(p => p?.arms?.a); this.zeile = new Map(P.map((p, i) => [p.id, i])); if (!P.length) return; const H = this.H = 2 ** Math.ceil(Math.log2(P.length * ZEILE)), c = this.canvas = document.createElement('canvas'); c.width = BREIT; c.height = H;
    const t = this.tafel = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false; this.bereit = this.malen().then(() => { if (this.weg) return; for (const art in FELD) this.L[art] = new Lage(scene, art, t); }).catch(e => console.warn('Heraldik:', e.message));
  }
  async malen() {
    const g = this.canvas.getContext('2d');
    for (const p of this.P) {
      const y = this.zeile.get(p.id) * ZEILE, w = p.arms, farbe = tuch(TEAM[p.color % TEAM.length]?.fahne || w.a);
      const S = { fahne: fahne(w, farbe), banner: banner(w, farbe), schild: schild(w) };
      for (const art in S) {
        const i = await bildVon(S[art]), [x, , b, h] = FELD[art];
        if (art === 'schild') g.drawImage(i, x + 6, y + 1, 132, 158);
        else {
          // Der umgeschlagene Rand füllt auch die Nachbarpixel der kleineren
          // Mip-Stufen. Kein Farbsaum vom nächsten Spieler oder Schild.
          g.drawImage(i, x, y, b, h);
          g.drawImage(i, x + RAND, y + RAND, b - 2 * RAND, h - 2 * RAND);
        }
      }
    }
    this.tafel.needsUpdate = true;
  }
  ausschnitt(art, pl) {
    const cache = this._uv ||= { fahne: new Map(), banner: new Map(), schild: new Map() };
    let u = cache[art].get(pl);
    if (!u) {
      const [x, , b, h] = FELD[art], y = this.zeile.get(pl) * ZEILE, r = art === 'schild' ? 0.75 : RAND + 0.5;
      u = [(x + r) / BREIT, (y + r) / this.H, (x + b - r) / BREIT, (y + h - r) / this.H];
      cache[art].set(pl, u);
    }
    return u;
  }
  update(B) {
    const { L } = this; if (!L.schild) return; for (const k in L) L[k].n = 0;
    for (const b of B.vis) {
      if (b.prog < 1 || b.hp < b.mhp * 0.35 || !this.zeile.has(b.pl)) continue; const r = B.rec.get(b.id); if (!r || r.nach) continue;
      for (const a of r.q.tuecher ||= ohneDoppel(r.q.anchors.tuch || [])) if (!(a.y > r.cut)) this.tuch(b, r, a, a.x, a.z, a.y);
      if (B.fahnen.has(b.id) && r.deckFade !== 1) {
        const flag = b.t === 'towerGr' ? bastionFlag : TURM;
        for (const a of r.q.anchors.fahne || []) this.tuch(b, r, flag, a.x, a.z, a.y + flag.oben);
      }
    }
    for (const k in L) L[k].fertig();
  }
  tuch(b, r, a, ax, az, y) { const g = r.yaw + (a.ry || 0), d = cs(a.ry || 0) - sn(a.ry || 0), u = this.ausschnitt(a.k, b.pl); this.L[a.k].dazu(b.cx + ax * r.c + az * r.s, b.y + y, b.cz - ax * r.s + az * r.c, g, a.l || a.w, a.h, a.phase ?? (ax + az), d, u[0], u[1], u[2], u[3]); }
  dispose() { this.weg = 1; for (const k in this.L) this.L[k].dispose(); this.tafel?.dispose(); this.L = {}; }
}
