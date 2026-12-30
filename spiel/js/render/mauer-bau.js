// Mauern entstehen vor den Augen des Spielers. In der Simulation steht eine Mauer sofort, eine geflickte Bresche nach ihren Mann-Takten. Hier geht es nur um das Bild.
//
// 1. Neue Mauern (Wachstum)   In 3 bis 6 s, Lage um Lage, entlang des gezogenen Zugs versetzt: Einzelne Steine setzen sich auf die Krone, dahinter gibt der Shader die fertige Mauer bis zu dieser Lage frei. Palisaden: Pfahl um Pfahl in den Boden.
//                             Steht der Feind nah oder jemand auf der Mauer, ist sie sofort ganz da, nach dem Laden auch.
// 2. Geflickte Breschen       (Baustellen) jedes Stück des Bohlwerks geht seinen Weg nach dem Baufortschritt aus w.notbau. Dazu Holzstapel, Schutthaufen und abgelegte Waffen.
// 3. Mauer über einer Bresche wächst langsamer, mit Gerüst, und bleibt heller als der alte Stein (frisch()).
//
// Gezeichnet wird mit denselben Zeichnern wie der fertige Mauerblock (WallView.kachel). Solange eine Kachel hier entsteht, lässt der Block sie aus.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, attribute, varying, uniform, positionGeometry, normalGeometry, normalLocal, vec3, float, clamp, floor, mix, max, sin, cos, dot, cross, select, fract } from '../../lib/three.tsl.js';
import { makeBuildMaterial, wehen } from './material.js';
import { LAY, LAY_SCALE } from './textures.js';
import { lin } from './kit.js';
import { hash2 } from '../core/rng.js';
import { WALL_BY_K } from '../data/buildings.js';
import { LAGE as STAMM, KRONE } from './mauer-holz.js';
import { TEIL, FUELLEN, tempo, stand, WERK, ZU, RX, RZ, LEGEN, STREBE_S, SEITLICH, zugzeit, richtE, untermHolz, strebeE } from '../sim/flickwerk.js';
import { bauplatz, zimmern, rahmen, aufzug, strebeLage, strebeLiegt, SEIL, EICHE } from './bresche-bohlwerk.js';
import { EXTRA } from './figures.js';
import { ANIM } from '../data/kinds.js';
import { hebPhase, hebVor, SEILWEG, SEILGRIFF, SEILSCHRAEG } from './figures/arbeit-bohlwerk.js';

const { min, abs, ceil } = Math, streu = takt => min(STREU, takt * 0.9), CONN = 0, LAGE = 0.29, ZIEGEL = 1.3 / 24, FALL = 0.13, STREU = 0.15; // Höhe einer Lage aus Quadern und aus Backstein (Raster der Textur), Fallzeit eines Steins, so ungleich setzen sich die Steine einer Lage. streu(): nie so sehr, dass einer vor dem liegt, auf dem er ruht
const los = (k, j) => { const v = k * 0.7548777 + j * 0.5698403; return v - Math.floor(v); }; // wann in seiner Lage ein Stein dran ist. Steht genauso in lagenStoff()
const LANG = { staender: [SEITLICH, 0.87, 0.60, 2.64, 0.0825, 0.075, 0], strebe: [SEITLICH, 0.853, 0, 1.84, 0.065, 0.06, 2] }, HUBZEIT = 0.42; // Holz auf der Schulter: seitlich, Höhe, Mitte nach vorn, Länge, halbe Höhe und Breite, Farbe · so lange dauert das Aufheben
const DAUER = 3.4, ZUG = 1.9, JUNG = 5.2, FEIND = 11, STUECK = 5; // eine Kachel, Versatz über den ganzen Zug, eine Kachel über einer alten Bresche (Sekunden), Abstand, in dem der Feind keine Zeit lässt, so viele Kacheln teilen sich ein Netz
const klemm = (v, a, b) => (v < a ? a : v > b ? b : v), glatt = v => v.mul(v).mul(float(3).sub(v.mul(2)));
export const FRISCH = { stein: [1.5, 1.45, 1.35], ziegel: [1.8, 2.3, 2.2], feld: [1.95, 1.88, 1.70], holz: [1.62, 1.5, 1.24] }; // Ton des jüngeren Steins: heller, Backstein auch blasser, ohne den Ruß der alten Wand
const uhr = () => uniform(0).onObjectUpdate(({ object }) => object?.userData.uhr ?? 0);

// ---------- Stoffe ----------
// Jedes Stück für sich: aZeit = Beginn, Dauer, Art, Ende · aWeg = Versatz am Anfang, Kippwinkel · aFuss = Drehpunkt, Richtung der Achse
function stueckStoff() {
  const m = makeBuildMaterial(), t = uhr(), Z = attribute('aZeit', 'vec4'), W = attribute('aWeg', 'vec4'), F = attribute('aFuss', 'vec4'), aux = attribute('aux', 'vec4');
  m.shadowSide = THREE.FrontSide; m.positionNode = Fn(() => {
    const rein = clamp(t.sub(Z.x).div(Z.y), 0, 1), e = select(Z.z.greaterThan(3.5).and(Z.z.lessThan(4.5)), rein.min(clamp(Z.w.sub(t).div(Z.y), 0, 1)), rein).toVar(), staender = Z.z.greaterThan(2.5).and(Z.z.lessThan(3.5)), pfahl = Z.z.greaterThan(4.5), hoch = glatt(clamp(e.div(0.6), 0, 1)), hin = glatt(clamp(e.sub(0.42).div(0.58), 0, 1)), g = glatt(e);
    const kurz = glatt(clamp(e.div(0.22), 0, 1)), lang = glatt(clamp(e.sub(0.22).div(0.78), 0, 1)), ex = select(Z.z.lessThan(0.5), hin, select(staender, kurz.mul(0.272).add(lang.mul(0.728)), select(pfahl, glatt(clamp(e.div(0.78), 0, 1)), g))).oneMinus().toVar(), ey = select(Z.z.lessThan(0.5), hoch, select(Z.z.lessThan(1.5), e.mul(e), select(staender, kurz, select(pfahl, clamp(e.sub(0.8).div(0.2), 0, 1).pow(2), g)))).oneMinus(), w = W.w.mul(ex).toVar(), a = vec3(sin(F.w), 0, cos(F.w)).toVar(), c = cos(w).toVar(), s = sin(w).toVar();
    const dreh = v => v.mul(c).add(cross(a, v).mul(s)).add(a.mul(dot(a, v)).mul(c.oneMinus())); normalLocal.assign(dreh(normalGeometry));
    const p = dreh(positionGeometry.sub(F.xyz)).add(F.xyz).add(W.xyz.mul(vec3(ex, ey, ex))).add(wehen(positionGeometry.x.add(positionGeometry.z), max(aux.z, 0)));
    return select(t.lessThan(Z.x).or(t.greaterThanEqual(Z.w)), vec3(F.x, -90, F.z), p); // noch nicht da oder schon fort: alle Ecken auf einen Punkt tief unter der Karte
  })(); return m;
}
// Fertige Mauer, freigegeben Stein um Stein: aLage = Höhe in Lagen, Beginn, Zeit je Lage, Steine je Kachel. Waagerechte Flächen kommen mit ihrer Lage, Erde (Steine unter 0) wächst ohne Stufen in die Höhe. Laub hat keine Lagen (Zahl der Steine 0): Es erscheint Blatt um Blatt
function lagenStoff() {
  const m = makeBuildMaterial(), t = uhr(), L = varying(attribute('aLage', 'vec4')), n = varying(normalGeometry), p = positionGeometry; m.shadowSide = THREE.FrontSide;
  const lage = floor(max(L.x, 0)), g = varying(vec3(p.x, p.z, 0)), s = select(n.x.abs().greaterThan(n.z.abs()), g.y, g.x), erde = L.w.lessThan(-0.5), k = floor(s.mul(L.w).add(fract(lage.mul(0.5)))), los = fract(k.mul(0.7548777).add(lage.mul(0.5698403))), flach = n.y.abs().greaterThan(0.7).or(L.w.lessThan(0.5));
  m.maskNode = t.greaterThanEqual(L.y.add(select(erde, max(L.x, 0), lage).mul(L.z)).add(select(erde, float(0), select(flach, float(0.6), los).mul(L.z.mul(0.9).min(STREU))))); return m;
}
// Einzelne Steine und der Kern dahinter: aOrt = Mitte, Drehung · aMass = Größe, Beginn · aEnde = Ende, Fallhöhe, Dauer (0 = Fall eines Steins). Fallhöhe unter 0: Erde, die in dieser Zeit aufgeschüttet wird
function steinStoff() {
  const m = makeBuildMaterial({ instanced: true, mask: false }), t = uhr(), O = attribute('aOrt', 'vec4'), M = attribute('aMass', 'vec4'), E = attribute('aEnde', 'vec3');
  m.shadowSide = THREE.FrontSide; m.positionNode = Fn(() => { const v = clamp(t.sub(M.w).div(select(E.z.greaterThan(0), E.z, float(FALL))), 0, 1), e = select(E.y.lessThan(0), v.sqrt(), v).toVar(), c = cos(O.w).toVar(), s = sin(O.w).toVar(), p = positionGeometry.mul(M.xyz).toVar(), n = normalGeometry; normalLocal.assign(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s)))); const q = vec3(p.x.mul(c).add(p.z.mul(s)), p.y.add(e.mul(e).oneMinus().mul(E.y)), p.z.mul(c).sub(p.x.mul(s))).add(O.xyz); return select(t.lessThan(M.w).or(t.greaterThanEqual(E.x)), vec3(O.x, -90, O.z), q); })(); return m;
}

// ---------- Aus dem Puffer von walls.js wird ein Netz mit Zeiten ----------
const kugel = (g, b) => { g.boundingBox = new THREE.Box3(new THREE.Vector3(b.x0 - 2, b.y0 - 1, b.z0 - 2), new THREE.Vector3(b.x1 + 2, b.y1 + 2, b.z1 + 2)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g; };
export function stueckNetz(b) { // b.marken = [erste Ecke, Stück, …]; null = steht von Anfang an
  const n = b.n, M = b.marken, Z = new Float32Array(n * 4), W = new Float32Array(n * 4), F = new Float32Array(n * 4); let k = -2, m = null; for (let i = 0; i < n; i++) { while (k + 2 < M.length && M[k + 2] <= i) { k += 2; m = M[k + 1]; } const q = i * 4; if (!m) { Z[q] = -1e3; Z[q + 1] = 1; Z[q + 2] = 1; Z[q + 3] = 1e6; continue; } Z[q] = m.t; Z[q + 1] = m.dt; Z[q + 2] = m.art; Z[q + 3] = m.weg; W[q] = m.von[0]; W[q + 1] = m.von[1]; W[q + 2] = m.von[2]; W[q + 3] = m.kipp; F[q] = m.fuss[0]; F[q + 1] = m.fuss[1]; F[q + 2] = m.fuss[2]; F[q + 3] = m.achse; }
  const g = b.geometry(); g.setAttribute('aZeit', new THREE.BufferAttribute(Z, 4)); g.setAttribute('aWeg', new THREE.BufferAttribute(W, 4)); g.setAttribute('aFuss', new THREE.BufferAttribute(F, 4)); return kugel(g, b);
}
const lagenNetz = b => { const g = b.geometry(); g.setAttribute('aLage', new THREE.BufferAttribute(new Float32Array(b.lagen), 4)); return kugel(g, b); };

// Ein Würfel je Textur, alle Steine teilen ihn sich
const WUERFEL = new Map();
function wuerfel(lay) {
  let g = WUERFEL.get(lay); if (g) return g; g = new THREE.BoxGeometry(1, 1, 1); const n = g.attributes.position.count, s = LAY_SCALE[lay], uv = g.attributes.uv, c = new Float32Array(n * 3).fill(1), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { uv.setXY(i, uv.getX(i) * 0.42 / s, uv.getY(i) * LAGE / s); a[i * 4] = lay; a[i * 4 + 1] = 0.95; a[i * 4 + 3] = 1; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aux', new THREE.BufferAttribute(a, 4)); WUERFEL.set(lay, g); return g;
}
class Steine { // sammelt Steine einer Lage je Textur
  constructor() { this.L = new Map(); }
  leg(lay, x, y, z, yaw, sx, sy, sz, t, ende, fall, c, k, dauer = 0) { let A = this.L.get(lay); if (!A) this.L.set(lay, A = []); A.push(x, y, z, yaw, sx, sy, sz, t, ende, fall, c[0] * k, c[1] * k, c[2] * k, dauer); }
  netze(kasten) {
    return [...this.L].map(([lay, A]) => { const n = A.length / 14, w = wuerfel(lay), g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color', 'aux']) g.setAttribute(k, w.attributes[k]); g.setIndex(w.index); g.instanceCount = n; const d = new Float32Array(n * 18); for (let i = 0; i < n; i++) { for (let j = 0; j < 13; j++) d[i * 18 + j] = A[i * 14 + j]; d[i * 18 + 13] = 1; d[i * 18 + 16] = hash2(i, 7, 921); d[i * 18 + 17] = A[i * 14 + 13]; } /* aEnde steht am Stück, dahinter Farbe und Zustand */ for (let i = 0; i < n; i++) { const o = i * 18, dauer = d[o + 17]; d.copyWithin(o + 11, o + 10, o + 17); d[o + 10] = dauer; } const q = new THREE.InstancedInterleavedBuffer(d, 18, 1); // ein Puffer für alles: WebGPU erlaubt höchstens acht
      for (const [k, z, o] of [['aOrt', 4, 0], ['aMass', 4, 4], ['aEnde', 3, 8], ['iTeam', 3, 11], ['iState', 4, 14]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(q, z, o)); g.boundingBox = kasten.clone(); g.boundingSphere = kasten.getBoundingSphere(new THREE.Sphere()); return g; });
  }
}

// Ein Stück Seil: Zylinder von 0 bis 1, gestreckt zwischen zwei Punkten
let SEILSTUECK = null;
function seilstueck() {
  if (SEILSTUECK) return SEILSTUECK; const g = SEILSTUECK = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0), n = g.attributes.position.count, c = new Float32Array(n * 3), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { c.set(SEIL, i * 3); a[i * 4] = LAY.WICKER; a[i * 4 + 1] = 0.95; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aux', new THREE.BufferAttribute(a, 4)); return g;
}
const seilStoff = () => { const m = makeBuildMaterial(); m.shadowSide = THREE.FrontSide; return m; }, _y = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
function strecke(m, a, b, r) { m.visible = true; _a.fromArray(a); _v.fromArray(b).sub(_a); const l = _v.length() || 1e-3; _q.setFromUnitVectors(_y, _v.multiplyScalar(1 / l)); m.matrix.compose(_a, _q, _s.set(r, l, r)); m.matrixWorldNeedsUpdate = true; }

export class Bauschau {
  // V = WallView. o = { sieht(x, z): im Bild?, staub(x, y, z, s) }. Ohne o steht jede neue Mauer sofort (Prüfläufe, Kulissen)
  constructor(V, C, o) {
    this.V = V; this.C = C; this.o = o; this.neue = []; this.tiles = new Map(); this.zuege = []; this.stellen = new Map(); this.plaetze = new Map(); this.zeit = 0; this.letzte = 0; this.kahl = new Map(); this.flug = new Map(); this.hoelzer = {}; this.wurzel = new THREE.Group(); this.wurzel.name = 'mauerbau'; this.wurzel.matrixAutoUpdate = false; V.group.add(this.wurzel);
    this.stoff = { stueck: stueckStoff(), lagen: lagenStoff(), stein: steinStoff(), seil: seilStoff() };
  }
  hat(i) { return this.tiles.has(i); } // Kachel entsteht gerade hier, der Mauerblock lässt sie aus
  netz(g, art, uhr) { const m = new THREE.Mesh(g, this.stoff[art]); m.name = 'bau:' + art; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.uhr = uhr; this.wurzel.add(m); return m; }
  weg(L) { for (const m of L) { m.removeFromParent(); m.geometry.dispose(); } L.length = 0; }
  // Ein Stäubchen von jeder Sorte, damit die Grafikkarte im Ladebild übersetzt (siehe staub() in walls.js)
  probe(b) {
    const y = -80, L = []; b.reset(); b.marken = []; b.stueck({ t: 0, dt: 1, art: 0, weg: 9, von: [0, 0, 0], kipp: 0, fuss: [0, y, 0], achse: 0 }); b.col(this.C.stone, LAY.PLAIN).quad(0, y, 0, 0, y, 0.01, 0.01, y, 0.01, 0.01, y, 0); L.push(this.netz(stueckNetz(b), 'stueck', 0.5)); b.reset(); b.lagen = []; b.hoehe = LAGE; b.zellen = 2; b.unten = y; b.beginn = 0; b.takt = 0; b.quad(0, y, 0, 0, y, 0.01, 0.01, y, 0.01, 0.01, y, 0); L.push(this.netz(lagenNetz(b), 'lagen', 0.5));
    const S = new Steine(); S.leg(LAY.PLAIN, 0, y, 0, 0, 0.01, 0.01, 0.01, 0, 9, 0, [1, 1, 1], 1); S.leg(LAY.BRICK, 0, y, 0, 0, 0.01, 0.01, 0.01, 0, 9, 0, [1, 1, 1], 1); for (const g of S.netze(new THREE.Box3(new THREE.Vector3(-1, y - 1, -1), new THREE.Vector3(1, y + 1, 1)))) L.push(this.netz(g, 'stein', 0.5)); const seil = new THREE.Mesh(seilstueck(), this.stoff.seil); seil.position.y = y; seil.scale.setScalar(0.01); seil.castShadow = true; this.wurzel.add(seil); const holz = this.holz('strebe'); holz.matrix.makeScale(0.01, 0.01, 0.01).setPosition(0, y, 0); this.wurzel.add(holz); for (const m of L) m.frustumCulled = false; seil.frustumCulled = false; b.reset(); return () => { this.weg(L); seil.removeFromParent(); holz.removeFromParent(); };
  }

  // ---------- Neue Mauern ----------
  melde(i) { if (this.o && !this.V.first) this.neue.push(i); } // eine Kachel wurde eben gebaut
  bedroht(i) { const w = this.V.world, x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5, pl = w.wown[i]; return w.near(x, z, FEIND).some(u => (u.mil && u.hp > 0 && !u.under && w.foe(u.pl, pl)) || (u.up && abs(u.x - x) < 0.9 && abs(u.z - z) < 0.9)); }
  // Was abgerissen, getroffen oder zurückgenommen ist, wächst nicht mehr: Diese Kachel fällt heraus und steht noch im selben Bild im Block. Der Rest wächst weiter
  pruefe() {
    const V = this.V, w = V.world; for (const Z of this.zuege) if (!Z.fertig) { const heil = Z.T.filter(i => (Z.nachbar?.has(i) ? w.wk[i] : w.wk[i] === Z.art.get(i) && !V.stage(i) && !(w.naht?.[i] > 0 && w.naht[i] < 5))); if (heil.length === Z.T.length) continue; for (const i of Z.T) if (!heil.includes(i) && this.tiles.get(i)?.Z === Z) { this.tiles.delete(i); V.eine(i); } Z.T = heil; Z.neu = true; if (!heil.some(i => !Z.nachbar?.has(i))) this.schluss(Z); }
  }
  beginne() { // vor dem Umbau der Blöcke
    if (this.zuege.length) this.pruefe();
    const L = this.neue; if (!L.length) return; this.neue = []; const V = this.V, w = V.world, G = [...new Set(L)].filter(i => w.wk[i] && w.wk[i] < 4 && (!this.tiles.has(i) || (this.stellen.has(i) && w.wk[i] > 1)) && !V.stage(i) && !(w.naht?.[i] > 0 && w.naht[i] < 5) && this.o.sieht(i % w.N + 0.5, ((i / w.N) | 0) + 0.5)); if (!G.length || G.some(i => this.bedroht(i))) return;
    // Mauer über einer Baustelle, an der noch geflickt wird: Das Bohlwerk bleibt, wie weit es eben ist, und wird eingemauert
    const stand = new Map(); for (const i of G) { const e = this.stellen.get(i); if (e) { stand.set(i, e.uhr); this.weg(e.netze); this.seilWeg(e); this.stellen.delete(i); this.tiles.delete(i); } }
    const jung = G.filter(i => w.naht?.[i] >= ZU), alt = G.filter(i => !(w.naht?.[i] >= ZU)); for (const [T, lang] of [[alt, DAUER], [jung, JUNG]]) for (let k = 0, holz = T.some(i => w.wk[i] === 1), schritt = holz ? klemm(3.2 / T.length, 0.1, 0.4) : min(T === jung ? 0.1 : 0.2, ZUG / T.length); k < T.length; k += STUECK) { // in Stücken, jedes beginnt etwas später: So baut ein Bild nie mehr als ein paar Kacheln
      const G = T.slice(k, k + STUECK), Z = { T: [...G], T0: new Map(G.map((i, k) => [i, k * schritt])), art: new Map(G.map(i => [i, w.wk[i]])), stand, lang, jung: T === jung, t: -k * schritt, netze: [], alt: [], ende: G.length * schritt + (holz ? 1.45 : lang) + STREU + FALL + 0.5 + (T === jung ? 2.3 : 0), neu: true }; this.zuege.push(Z); for (const i of G) { this.tiles.set(i, { Z }); this.kahl.set(i, this.zeit); }
      // Die abgetreppte Bruchkante der Nachbarn bleibt stehen, bis der neue Stein daneben gleich hoch ist
      if (T === jung) for (const i of G) for (const d of [0, 1, 2, 3]) { const j = i + RX[d] + RZ[d] * w.N; if (w.wk[j] < 2 || w.wk[j] > 3 || this.tiles.has(j) || G.includes(j) || V.stage(j) > 1) continue; const g = V.stueckVon(j); if (!g) continue; const m = new THREE.Mesh(g, V.mat); m.name = 'bau:kante'; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.wurzel.add(m); Z.alt.push(m); Z.T.push(j); Z.T0.set(j, Z.T0.get(i)); (Z.nachbar ||= new Set()).add(j); this.tiles.set(j, { Z }); V.eine(j); }
    }
  }
  veraltet(i) { const q = this.tiles.get(i); if (q?.Z) q.Z.neu = true; else if (q) q.neu = true; } // Nachbar oder Linie hat sich geändert
  schluss(Z) { Z.fertig = true; for (const i of Z.T) if (this.tiles.get(i)?.Z === Z) { this.tiles.delete(i); this.V.eine(i); } }
  zeichneZug(Z) {
    const V = this.V, w = V.world, b = V.buf, N = w.N, S = new Steine(), kasten = new THREE.Box3(), D = []; this.weg(Z.netze); Z.neu = false; Z.maurer = []; V.umbau++;
    const fertig = () => { if (b.n) { const g = b.marken ? stueckNetz(b) : lagenNetz(b); kasten.union(g.boundingBox); Z.netze.push(this.netz(g, b.marken ? 'stueck' : 'lagen', Z.t)); } b.reset(); };
    const HOLZ = Z.T.filter(i => w.wk[i] === 1), STEIN = Z.T.filter(i => w.wk[i] > 1), T0 = Z.T0; b.reset();
    if (HOLZ.length) { b.marken = []; for (const i of HOLZ) this.pfaehle(b, i, T0.get(i)); fertig(); }
    // Blockwände (Prußen, Litauen): erst die Pfosten, dann Erde und Stämme Lage um Lage (lagenStoff und steine), zuletzt die Pfähle der Krone, einer nach dem anderen
    const BLOCK = STEIN.filter(i => V.holzwall(i) && !Z.nachbar?.has(i)); if (BLOCK.length) { b.marken = []; for (const i of BLOCK) this.blockholz(b, i, T0.get(i), Z.lang); fertig(); }
    if (STEIN.length) {
      b.lagen = []; for (const i of STEIN) { const m = this.mass(i, Z.jung), t = T0.get(i), takt = Z.lang / (m.n + 3); b.hoehe = m.hoehe; b.zellen = m.zellen; b.unten = m.unten; if (m.holz) b.zellen = 1; b.beginn = t + FALL; b.takt = takt; b.ohneLog = BLOCK.includes(i); V.kachel(b, i); b.ohneLog = false; if (!Z.nachbar?.has(i)) { this.steine(S, i, m, t, takt); D.push([i % N + 0.5, m.unten + 0.1, ((i / N) | 0) + 0.5, t]); if (m.holz) D.push([i % N + 0.5, m.unten + 0.9, ((i / N) | 0) + 0.5, t + 1 + hash2(i, 5, 963)]); } } fertig();
      for (const g of S.netze(kasten.isEmpty() ? new THREE.Box3() : kasten)) Z.netze.push(this.netz(g, 'stein', Z.t));
      if (Z.jung) { b.marken = []; V.umgemauert = true; for (const i of STEIN) { if (Z.nachbar?.has(i)) continue; // das Bohlwerk bleibt stehen, bis der neue Stein es umschließt. Erst wird die Anfüllung Stein um Stein abgetragen, dann die Strebe an der Wand hinabgelassen, die Balken selbst verschwinden in der Mauer
          const t = T0.get(i), da = Z.stand.get(i) ?? 2; if (w.naht[i] > ZU) { b.altbau = (p, weg) => (weg < 2 || p > da ? { t: -1e3, weg: -1 } : p >= TEIL.balken ? { t: -1e3, art: 4, dt: 0.4, weg: t + (p > FUELLEN + 0.022 || p < FUELLEN ? 1.95 : p > FUELLEN + 0.0005 ? 0.45 + (FUELLEN + 0.021 - p) * 45 : 1.5), ...(p < FUELLEN || p > FUELLEN + 0.022 ? { ab: 1 } : {}) } : { t: -1e3, weg: t + Z.lang + FALL }); V.bohle(b, i, null); b.altbau = null; } this.geruest(b, i, t, Z); } V.umgemauert = false; fertig(); }
    } Z.wolken = D; b.reset();
  }
  // Höhe, Lagen und Steinlänge einer Kachel. Backstein in seinen echten Lagen, sonst Quader
  mass(i) {
    const V = this.V, N = V.N, x = i % N, z = (i / N) | 0, u = min(V.hc(x, z), V.hc(x + 1, z), V.hc(x, z + 1), V.hc(x + 1, z + 1)) - 0.06, oben = V.topOf(i), b = V.stoffe(V.buf, i), F = b.stoff && !b.stoff.holz ? b.stoff.farbe(this.C.stone, LAY.ASHLAR) : null, ziegel = F?.lay === LAY.BRICK; b.stoff = b.ton = b.jung = null; b.neuwand = b.neuholz = false;
    if (V.holzwall(i)) { const n = ceil((oben - u) / STAMM); return { unten: oben - n * STAMM, oben, hoehe: STAMM, holz: true, zellen: 1, n }; } // Stammlagen zählen von oben
    const hoehe = ziegel ? ZIEGEL : LAGE, unten = ziegel ? Math.floor(u / hoehe) * hoehe : u; return { unten, oben, hoehe, ziegel, zellen: ziegel ? 6 : 2, n: ceil((oben - unten) / hoehe) };
  }
  // Alles Rundholz einer Blockwand. Pfosten kippen von außen hoch und stehen im Boden, bevor die Erde kommt. Pfähle der Krone werden auf dem Gang aufgestellt und hineingetrieben. Kurze Enden an den Ecken kommen mit ihrer Lage
  blockholz(b, i, t, lang) {
    const V = this.V, m = this.mass(i), takt = lang / (m.n + 3), f = V.linie?.get(i), A = [0, 0, 0, 0], B = [0, 0, 0, 0]; let k = 0;
    b.jeLog = (ay, ax, az, by) => {
      A[0] = ax; A[1] = az; B[0] = ax + b.nx * 0.1; B[1] = az + b.nz * 0.1; if (f) { const x = B[0], z = B[1]; f.S.lege(ax, az, A); f.S.lege(x, z, B); } const steht = by - ay > 0.4, krone = ay > m.oben - 0.7, nach = krone ? -1 : 1, achse = Math.atan2((B[1] - A[1]) * nach, (A[0] - B[0]) * nach);
      if (!steht) return { t: t + FALL + klemm(Math.floor((ay - m.unten) / m.hoehe), 0, m.n) * takt + streu(takt), dt: 0.1, art: 1, weg: 1e6, von: [0, 0.03, 0], kipp: 0, fuss: [0, 0, 0], achse: 0 };
      if (krone) return { t: t + FALL + (m.n + 0.2 + (KRONE - 1.6) * ((k++ % 7) / 6) + 0.2 * hash2(i, k, 965)) * takt, dt: 0.36, art: 5, weg: 1e6, von: [0, 0.22, 0], kipp: 1, fuss: [A[0], ay, A[1]], achse };
      return { t: t + 0.12 * hash2(i, k, 967), dt: 0.62, art: 5, weg: 1e6, von: [0, 0.12, 0], kipp: 1.25, fuss: [A[0], m.unten, A[1]], achse, tief: m.unten - 0.2 };
    }; b.rest = { t: 1e8, dt: 1, art: 1, weg: 1e6, von: [0, 0, 0], kipp: 0, fuss: [0, 0, 0], achse: 0 }; b.stueck(b.rest); V.kachel(b, i); b.jeLog = b.rest = null;
  }
  // Pfahl um Pfahl: wächst glatt und leicht geneigt aus dem Boden, danach Riegel und Erdwall
  pfaehle(b, i, t) {
    const V = this.V, w = V.world, x = i % w.N, z = (i / w.N) | 0, quer = w.wk[i - 1] || w.wk[i + 1] ? 0 : 1, f = V.linie?.get(i), R = [0, 0, 0, 0], fuss = (x, y, z) => { if (!f) return [x, y, z]; f.S.lege(x, z, R); return [R[0], y, R[1]]; }; let k = 0; // auf der geschwungenen Linie liegt der Fuß woanders als im Raster
    const achse = quer ? 0 : Math.PI / 2;
    b.jeLog = (ay, ax, az) => { const n = k++; return { t: t + min(0.66, 0.055 * n) + 0.04 * hash2(i, n + 1, 959), dt: 0.44, art: 2, weg: 1e6, von: [0, -1.8, 0], kipp: (hash2(i, n + 1, 961) - 0.5) * 0.26, fuss: fuss(ax, ay, az), achse }; };
    b.rest = { t: t + 0.55, dt: 0.45, art: 2, weg: 1e6, von: [0, -0.35, 0], kipp: 0, fuss: [0, 0, 0], achse: 0 }; b.stueck(b.rest); V.kachel(b, i); b.jeLog = b.rest = null;
  }
  // Einzelne Steine auf ihrem letzten Handbreit Weg. Sobald einer sitzt, gibt der Shader (lagenStoff) genau diese Stelle der fertigen Mauer frei, mit derselben Einteilung: zellen Steine je Kachel, jede zweite Lage um einen halben versetzt
  steine(S, i, m, t0, takt) {
    const V = this.V, w = V.world, f = V.linie?.get(i), Q = f ? f.S.lade(V.umbau).sicht : V, X = f ? f.x : i % w.N, Y = f ? f.z : (i / w.N) | 0, c = Q.cls[f ? f.i : i], R = [0, 0, 0, 0], b = V.stoffe(V.buf, i), eigen = b.stoff?.holz ? null : b.stoff, jung = b.jung, F = eigen ? eigen.farbe(this.C.stone, LAY.ASHLAR, this.C.stone) : { c: this.C.stone, lay: LAY.PLAIN }, ton = (m.ziegel ? jung && jung.map(v => v * 0.62) : b.ton) || (m.ziegel ? [0.92, 0.92, 0.92] : [0.86, 0.85, 0.83]), col = [0, 1, 2].map(k => F.c[k] * ton[k]), kern = [0, 1, 2].map(k => this.C.core[k] * 1.15), kante = d => (c >> (4 * d)) & 15; b.linie = null; b.stoff = b.ton = b.jung = null; b.neuwand = b.neuholz = false; const erde = m.holz ? V.stoffZu(w.wown[i]).farbe(this.C.core, LAY.PLAIN).c : null, dreck = erde && erde.map(v => v * 1.1);
    if (V.dia[i]) { // schräge Einzelkachel: Die Steine setzt hier nur der Shader, aber hohl ist sie nicht
      const p = (V.dia[i] & 7) - 1, q = (p + 1) & 3, x = X + 0.5 + (RX[p] + RX[q]) / 4, z = Y + 0.5 + (RZ[p] + RZ[q]) / 4, a = Math.atan2(RX[p] + RX[q], RZ[p] + RZ[q]), grob = m.ziegel ? 5 : 1; for (let j = 0; j < m.n; j += grob) { const y = m.unten + m.hoehe * j, h = min(m.hoehe * grob, m.oben - 0.06 - y); if (h < 0.02) break; S.leg(m.holz ? LAY.SOIL : LAY.PLAIN, x, y + h / 2, z, a, 0.72, h, 1.12, t0 + FALL + (m.holz ? j * takt : streu(takt) + (j + grob - 1) * takt), 1e6, m.holz ? -h : 0, dreck || kern, 0.92 + 0.14 * hash2(j, i, 931), m.holz ? takt : 0); } return;
    }
    const DX = RX, DZ = RZ, welt = (s, o, d) => { const x = X + 0.5 + DZ[d] * s + DX[d] * o, z = Y + 0.5 - DX[d] * s + DZ[d] * o; if (!f) return [x, z, Math.atan2(DX[d], DZ[d])]; f.S.lege(x, z, R); const q = R[0], r = R[1]; f.S.lege(x + DX[d] * 0.1, z + DZ[d] * 0.1, R); return [q, r, Math.atan2(R[0] - q, R[1] - r)]; };
    const l = d => (kante(d) === CONN ? 0.5 : 0.35), x0 = -l(3), x1 = l(1), z0 = -l(2), z1 = l(0), M = m.zellen, grob = m.ziegel ? 5 : 1, fall = m.ziegel ? 0.05 : 0.10;
    if (m.holz) { // Wall aus Erde: Er wächst als Ganzes in die Höhe, unten breit wie die Böschung. Darüber fällt Stamm auf Stamm
      const g = V.ground(i % w.N + 0.5, ((i / w.N) | 0) + 0.5), ring = w.wk[i] === 3, he = (m.oben - g) * (ring ? 0.44 : 0.4), breit = (d, v) => { if (kante(d) === CONN) return 0.5; const oo = (ring ? 0.2 : 0.13) * (kante(d) === 2 ? 1 : 0.7), k = 0.46 + oo * 0.72; return v < 0.42 ? k + oo * 0.28 * (1 - v / 0.42) : k + (0.39 - k) * (v - 0.42) / 0.58; }, /* knapp unter der Böschung in mauer-holz.js */ stamm = V.stoffZu(w.wown[i]).farbe(this.C.stone, LAY.ASHLAR), holz = [...stamm.c], hl = stamm.lay;
      for (let j = 0; j < m.n; j++) {
        const y = m.unten + m.hoehe * j, h = min(m.hoehe, m.oben - 0.05 - y), v = klemm((y + h - g) / he, 0, 1); if (h < 0.02) break; const a0 = -breit(3, v), a1 = breit(1, v), c0 = -breit(2, v), c1 = breit(0, v), [kx, kz, ka] = f ? welt((a0 + a1) / 2 * -1, (c0 + c1) / -2, 2) : [X + 0.5 + (a0 + a1) / 2, Y + 0.5 + (c0 + c1) / 2, 0]; S.leg(LAY.SOIL, kx, y + h / 2, kz, ka, a1 - a0, h, c1 - c0, t0 + FALL + j * takt, 1e6, -h, dreck, 0.92 + 0.14 * hash2(j, i, 931), takt);
        if (y > g + he * 0.5) for (let d = 0; d < 4; d++) if (kante(d) === 1 || kante(d) === 2) { const l = kante((d + 3) & 3) === CONN ? -0.5 : -0.39, e = kante((d + 1) & 3) === CONN ? 0.5 : 0.39, [px, pz, pa] = welt((l + e) / 2, 0.41, d), k = Math.floor((DZ[d] ? X : Y) + 0.5 + (j & 1) * 0.5), da = t0 + j * takt + streu(takt) * los(k, j); S.leg(hl, px, y + h / 2 - (kante(d) === 1 ? 0.12 : 0), pz, pa, e - l - 0.02, h - 0.02, 0.1, da, da + FALL + 0.05, 0.13, holz, 0.9 + 0.2 * hash2(k, j, 935)); }
      } return;
    }
    for (let j = 0; j < m.n; j += grob) { const y = m.unten + m.hoehe * j, h = min(m.hoehe * grob, m.oben - 0.06 - y); if (h < 0.02) break; const [kx, kz, ka] = f ? welt((x0 + x1) / 2 * -1, (z0 + z1) / -2, 2) : [X + 0.5 + (x0 + x1) / 2, Y + 0.5 + (z0 + z1) / 2, 0]; S.leg(LAY.PLAIN, kx, y + h / 2, kz, ka, x1 - x0, h, z1 - z0, t0 + FALL + streu(takt) + (j + grob - 1) * takt, 1e6, 0, kern, 0.92 + 0.14 * hash2(j, i, 931)); }
    for (let j = 0; j < m.n; j++) for (let d = 0; d < 4; d++) {
      if (kante(d) === CONN) continue; const y = m.unten + m.hoehe * j, h = min(m.hoehe, m.oben - y); if (h < 0.02) continue; const a = kante((d + 3) & 3) === CONN ? -0.5 : -0.37, e = kante((d + 1) & 3) === CONN ? 0.5 : 0.37, laengs = DZ[d] ? 1 : 0, g = laengs ? DZ[d] : -DX[d], mitte = (laengs ? X : Y) + 0.5, p = mitte + g * a, q = mitte + g * e, lo = min(p, q), hi = p + q - lo, v = (j & 1) * 0.5;
      for (let k = Math.floor(lo * M + v); (k - v) / M < hi - 0.01; k++) { const u0 = Math.max(lo, (k - v) / M), u1 = min(hi, (k + 1 - v) / M); if (u1 - u0 < 0.03) continue; const [px, pz, pa] = welt(((u0 + u1) / 2 - mitte) * g, 0.30, d), r = hash2(k, j, 935), da = t0 + j * takt + streu(takt) * los(k, j); S.leg(LAY.PLAIN, px, y + h / 2, pz, pa, u1 - u0 - 0.008, h - 0.006, 0.17, da, da + FALL + 0.03, fall * (0.7 + 0.5 * r), col, 0.88 + 0.24 * r); }
    }
  }
  // Gerüst an der Innenseite, solange über einer alten Bresche gemauert wird. Dazu Mörtelkübel, ein Stoß Steine und zwei Maurer. Abgebaut wird von oben nach unten, jedes Stück geht den Weg zurück, den es kam
  geruest(b, i, t0, Z) {
    const V = this.V, w = V.world, C = this.C, x = i % w.N, z = (i / w.N) | 0, H = zimmern(b, C), T = V.topOf(i), p = w.pl[w.wown[i]], ns = [1, 3].some(d => w.wk[i + RX[d] + RZ[d] * w.N]) ? [0, 2] : [1, 3], n0 = (w.naht[i] % ZU) - 1, d = n0 >= 0 ? n0 : ((p?.sx ?? x) - x) * RX[ns[0]] + ((p?.sz ?? z) - z) * RZ[ns[0]] >= 0 ? ns[0] : ns[1], ende = t0 + Z.lang + 0.5, j = i + RX[d] + RZ[d] * w.N; if (w.occ[j] || w.wk[j]) return;
    b.stoff = b.ton = b.jung = null; b.neuwand = b.neuholz = false; b.linie = null; b.frame(x + 0.5, z + 0.5, d); const R = rahmen(b, x + 0.5, z + 0.5), P = (s, q, y) => [x + 0.5 + b.rx * s + b.nx * q, y, z + 0.5 + b.rz * s + b.nz * q], G = (s, q) => V.ground(P(s, q, 0)[0], P(s, q, 0)[2]), set = (t, weg, y = 0.4, kipp = 0, s = 0, q = 0.2) => { const f = P(s, 1.12, G(s, 1.12)); b.stueck({ t: t0 + t, dt: 0.34, art: 4, weg: ende + weg, von: R.von(0, q, y), kipp, fuss: f, achse: R.achse }); }, holz = lin('#946842'), h = e => hash2(i, e, 941), boden = V.ground(x + 0.5, z + 0.5), RANG = []; for (let y = 1; y < T - boden - 0.5; y += 1.05) RANG.push(y);
    const r = (d + 1) & 3, rechts = this.tiles.get(i + RX[r] + RZ[r] * w.N)?.Z !== Z || Z.nachbar?.has(i + RX[r] + RZ[r] * w.N); for (const s of rechts ? [-0.48, 0.48] : [-0.48]) { set(0.05 + 0.12 * (s > 0), 1.75, 0.8, 0.22, s, 0); H.balken(P(s, 1.12, G(s, 1.12) - 0.1), P(s, 1.12, T - 0.25), 0.032, 0.032, holz, 1); }
    RANG.forEach((y, k) => { const Y = boden + y, t = 0.45 + Z.lang * 0.3 * k, ab = 1.25 - 0.5 * k; set(t, ab + 0.2); H.balken(P(-0.55, 1.12, Y), P(0.55, 1.12, Y), 0.026, 0.026, holz, 1); set(t + 0.08, ab + 0.12); H.balken(P(0.42, 0.6, Y + 0.03), P(0.42, 1.24, Y + 0.03), 0.024, 0.024, holz, 0.95); for (const q of [0.74, 0.92]) { set(t + 0.16 + q * 0.1, ab - q * 0.12); b.a(0.9); H.balken(P(-0.52, q, Y + 0.07), P(0.52, q, Y + 0.07), 0.018, 0.085, lin('#b48a58'), 0.92 + 0.16 * h(k + q * 9)); } });
    // Ein Maurer je zweiter Kachel: erst am Boden, dann Lage um Lage höher
    const nr = Z.T.indexOf(i); if (nr % 2 === 0 || Z.T.length - (Z.nachbar?.size || 0) < 2) { const m = this.mass(i), takt = Z.lang / (m.n + 3), wann = y => t0 + FALL + klemm((boden + y - 0.35 - m.unten) / m.hoehe, 0, m.n) * takt, q = P(0.1 * (h(5) - 0.5), 0.83, 0), v = P(0.1 * (h(5) - 0.5), 1.42, 0); Z.maurer.push({ i, x: q[0], z: q[2], vx: v[0], vz: v[2], yaw: Math.atan2(-RX[d], -RZ[d]), von: t0 + 0.35, bis: t0 + Z.lang + 0.15, stufen: [[0, G(0, 0.9)], ...RANG.map(y => [wann(y) , boden + y + 0.09])] }); }
    const [mx, , mz] = P(0, 1.6, 0); if (hash2(i, 3, 943) < 0.55 || w.near(mx, mz, 0.6).length) { b.stueck(null); return; } set(0.1, 1.4, 0.12, 0, 0, 0.3); const g = G(0, 1.55); H.balken(P(-0.2, 1.6, g + 0.1), P(0.16, 1.62, g + 0.1), 0.1, 0.14, lin('#7d6b52'), 1); b.col(lin('#c9c2b2'), LAY.PLASTER).k(1.1).a(1).m(0); b.fb(-0.17, 0.13, g + 0.2, g + 0.208, 1.6 - 0.11 - 0.5, 1.6 + 0.13 - 0.5, 16); b.stueck(null);
  }
  // Die Maurer auf dem Gerüst: reine Bildfiguren, die Rechnung kennt sie nicht (gerufen aus stage.js)
  maurer(add, o, ANIM, T) {
    for (const Z of this.zuege) for (const m of Z.fertig ? [] : Z.maurer || []) {
      const t = Z.t; if (t < m.von || t > m.bis + 1.5) continue; let y = m.stufen[0][1], steigt = 0; for (let k = 1; k < m.stufen.length; k++) { const [w, h] = m.stufen[k], e = klemm((t - w) / 0.7, 0, 1); if (e > 0) { y += (h - y) * e; steigt = e < 1 ? e : 0; } }
      const ab = klemm((t - m.bis) / 1.1, 0, 1); if (ab > 0) { y += (m.stufen[0][1] - y) * ab; steigt = ab < 1 ? 1 - ab : 0; } const unten = y < m.stufen[0][1] + 0.02, v = m.stufen.length > 1 && (steigt || !unten) ? 1 : 0, a = steigt ? 1 : 0, X = m.x + (m.vx - m.x) * a * 0.55, z = m.z + (m.vz - m.z) * a * 0.55; void v;
      Object.assign(o, { team: undefined, tracht: undefined, carry: null, seed: hash2(m.i, 9, 961), scale: 1, fade: 1 - klemm((t - m.von) / 0.35, 0, 1) * klemm((m.bis + 1.5 - t) / 0.35, 0, 1), id: 5e6 + m.i, rank: 0, style: 0, outfit: null, belt: null, opponent: null, frei: true, rx: 0, rz: 0, ry: 0, schwung: 0 }); add('quarryman', X, y, z, m.yaw, steigt ? ANIM.climb : ab >= 1 ? ANIM.idle : ANIM.mauern, T / 10 + m.i * 0.37 % 3, o); o.frei = false; o.fade = 0;
    }
  }

  // ---------- Geflickte Breschen ----------
  platzkarte(q) { return q.h ? q.h.join() + ',' + q.d : null; }
  // Ist gerade niemand da (Alarm, Angriff), hängt nichts in der Luft: Der Balken sinkt zurück, der Ständer wird wieder abgelegt oder steht
  halten(p) {
    if (p > TEIL.richten && p < TEIL.staender - 0.015) return richtE(p) < 0.5 ? TEIL.richten - 0.004 : TEIL.staender - 0.014; if (p > TEIL.balken && p < TEIL.streben) return strebeE(p) < 0.6 ? TEIL.balken : TEIL.streben;
    if (p > TEIL.staender && p < TEIL.balken) for (let z = 4; z >= 0; z--) if (p >= zugzeit(z)) return p - zugzeit(z) < (zugzeit(1) - zugzeit(0)) * 0.69 ? zugzeit(z) : p; return p;
  }
  // Wo steht die Baustelle? Den sichtbaren Stand führt die Rechnung (q.z in flickwerk.js). Hier wartet nur noch der Ständer, bis der Träger sich zur Wand gedreht hat, und ohne Leute hängt nichts in der Luft
  ziel(e, L) { const q = e.q, z = Math.max(stand(q), e.steht ? TEIL.richten + 0.004 : 0), H = e.haelt; if (!L.some(v => v.o.i === q.i)) return this.halten(min(e.uhr, z)); return H && this.V.tick - H.staender < 3 && e.uhr <= TEIL.richten ? min(z, TEIL.richten - 0.003) : z; }
  lage(rate, wahl) { this.rate = Math.max(1, rate); this.wahl = wahl ? this.V.world.idx(wahl[0], wahl[1]) : -1; } // aus stage.js: Spieltempo, angeklickte Mauer
  flicken(dt) {
    const V = this.V, w = V.world, L = w.notbau || [], S = this.stellen, b = V.buf; this.dt = dt; for (const [id, f] of this.flug) if (V.tick - f.tick > 2 || !S.size) { f.m.removeFromParent(); this.flug.delete(id); } if (!L.length && !S.size && !this.plaetze.size) return; let jetzt = 1; // je Bild entsteht höchstens ein Netz, damit der Klick nicht ruckelt
    const N = w.nachbau || [], leute = this.leute = L.length || N.length ? w.units.filter(u => u.o?.k === 'flick' && u.o.da && u.o.ab && !u.o.al) : []; for (const q of L) { if (w.wk[q.i]) continue; let e = S.get(q.i); if (!e) { S.set(q.i, e = { q, uhr: stand(q), neu: true, netze: [], v: q.v || 0, vt: 9, mitten: q.p > 0.02 }); if (e.mitten) e.uhr = this.ziel(e, leute); this.tiles.set(q.i, e); } /* mitten = eben geladen: alles steht sofort da */ e.q = q; e.da = V.tick; }
    for (const [i, e] of S) { // was aus der Liste ist, wurde fertig oder aufgegeben
      const rest = e.da !== V.tick && i !== this.wahl && N.find(q => q.i === i), weg = e.da !== V.tick && !rest; if (rest) e.q = rest; if (weg && !w.wk[i]) { this.weg(e.netze); this.seilWeg(e); S.delete(i); this.tiles.delete(i); V.touch(i % w.N, (i / w.N) | 0); continue; }
      if (weg && e.uhr < 0.9) { e.uhr = 0.99; if (e.plan) for (const s of [-0.3, 0.3]) this.o?.staub?.(...e.plan.ort(s, -0.5, e.plan.g + 0.5), 0.8); } // Feind, Beschuss, Befehl oder angeklickt: Es zählt schon, also steht es ganz da, und nichts baut sich ohne Hände
      const soll = weg ? 1.03 : this.ziel(e, leute), vor = e.uhr; e.uhr = min(vor + (soll - vor) * (1 - Math.exp(-dt * 9)), vor + dt * (weg ? 0.5 : tempo(vor) * (rest ? 1.4 : 1))); if (weg) e.uhr = Math.max(e.uhr, min(soll, vor + dt * 0.2));
      if (e.neu && (e.mitten || jetzt-- > 0)) { e.neu = e.mitten = false; this.weg(e.netze); b.reset(); b.marken = []; b.plan = {}; V.umbau++; V.bohle(b, i, e.q); e.plan = b.plan.ort ? b.plan : null; b.plan = null; if (b.n) e.netze.push(this.netz(stueckNetz(b), 'stueck', e.uhr)); b.reset(); if (e.plan?.strebe) { b.marken = []; strebeLiegt(b, this.C, e.plan); e.liegt = this.netz(stueckNetz(b), 'stueck', e.vt); e.netze.push(e.liegt); b.reset(); } }
      if (e.q.v > 0 && !e.v && !(V.tick - e.haelt?.strebe < 3)) { e.v = 1; e.vt = 0; } e.vt += dt; for (const m of e.netze) if (m !== e.liegt) m.userData.uhr = e.uhr; if (e.liegt) { e.liegt.userData.uhr = e.vt; e.liegt.visible = !weg && e.v > 0 && e.uhr < TEIL.balken + 0.001; }
      if (e.plan && this.o?.staub && (e.uhr > 0.01 && e.uhr < TEIL.raeumen || e.uhr > FUELLEN && e.uhr < 0.995) && (e.staub = (e.staub || 0) + dt) > 0.4) { e.staub = 0.15 * hash2(i, V.tick, 951); const q = e.plan.ort(0.7 * (hash2(i, V.tick, 953) - 0.5), e.uhr < 0.5 ? -0.2 : -0.6, 0); this.o.staub(q[0], e.plan.g + 0.1, q[2], 0.4); } // beim Räumen und Anfüllen staubt es ein wenig
      this.seile(e, i, weg); if (weg && e.uhr >= 1.025) { if (!e.ab) { e.ab = 1; this.tiles.delete(i); V.eine(i); } else if (!V.stale[i]) { this.weg(e.netze); S.delete(i); } }
    }
    this.vorplatz(dt, L, jetzt);
  }
  // Das Seil: vom Balken über den Kopf des Ständers in die Hände dessen, der zieht. Fünf gerade Stücke, jedes ein gestreckter Zylinder
  seile(e, i, weg) {
    const P = e.plan, p = e.uhr; if (!P || weg || p < TEIL.staender - 0.012 || p > TEIL.balken + 0.03) { this.seilWeg(e); return; }
    e.seil ||= Array.from({ length: 6 }, () => { const m = new THREE.Mesh(seilstueck(), this.stoff.seil); m.name = 'bau:seil'; m.castShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; this.wurzel.add(m); return m; });
    const A = aufzug(P, min(p, TEIL.balken - 1e-4)), kopf = P.ort(0, 0.10, P.hoch - 0.02), vorn = P.ort(0, 0.19, P.hoch - 0.005), am = e.hand && this.V.tick - e.hand.tick < 3 ? e.hand : null, ruht = A.z === 0 || p >= TEIL.balken, voll = p >= TEIL.balken, ein = klemm((p - TEIL.balken) / 0.028, 0, 1), rand = P.T + 0.03, hq = ruht ? -0.14 : A.hq, hy = ruht ? P.g + 1.3 + (rand - P.g - 1.3) * ein : A.hy + 0.24, H = P.ort(0, hq, min(hy, P.hoch - 0.1));
    // Steht die Wand, hängt das Seil über ihre Oberkante nach innen und wird zum Schluss über den Kopf des Ständers eingeholt
    const S = e.seil, kante = P.ort(0, -0.14, rand), zieh = (m, a, b) => strecke(m, a, b, 0.0125), last = !ruht && A.zur === 0; if (voll) { S[2].visible = ein < 1; if (ein < 1) zieh(S[2], H, kante); S[3].visible = false; zieh(S[0], kante, kopf); } else { zieh(S[0], H, kopf); for (const [k, s] of [[2, -0.36], [3, 0.36]]) { S[k].visible = last; if (last) zieh(S[k], P.ort(s, hq, A.hy + 0.08), H); } } zieh(S[1], kopf, vorn);
    if (am) { zieh(S[4], am.oben, kopf); zieh(S[5], am.unten, am.oben); } else if (voll) zieh(S[4], P.ort(0.05, -0.17, P.g + 0.02 + (rand - P.g - 0.05) * ein), kante); else zieh(S[4], P.ort(0.05, -0.22, P.g + 0.02), kopf); S[5].visible = !!am;
    e.lauf = (e.lauf ?? 0) + (e.hoehe === undefined ? 0 : ruht ? 0 : (hy - e.hoehe) / SEILWEG); e.hoehe = hy;
  }
  seilWeg(e) { if (e.seil) { for (const m of e.seil) m.removeFromParent(); e.seil = null; } }
  // Haltung und kleiner Versatz für einen Mann am Werkstück (gerufen aus stage.js). wie = -1: seine eigene Bewegung gilt
  haltung(u, m) {
    const e = this.stellen.get(u.o.i), P = e?.plan, r = this.griff(e, u, P && u.o.da ? u.o.r : 0), Q = this.pose ||= { wie: -1, zeit: 0, yaw: 0, last: null, hart: false }; Q.wie = -1; this.schulter(u, m, e, Q); let o = -1, s = r ? P.sinn * (u.o.ss || 0) : 0; const quer = weit => (abs(s) < 0.25 ? 0 : klemm(s, -weit, weit)); /* steht etwas vor der Lücke, arbeitet er daneben und nicht darin */ const heb = h => { Q.wie = EXTRA.bwHeben; Q.zeit = hebPhase(h - m.y); };
    if (r === WERK.richten) { const f = richtE(e.uhr); o = untermHolz(f); s = quer(0.5); if (f < 0.8) Q.wie = EXTRA.bwRichten; else heb(m.y + 0.86); }
    else if (r === WERK.legen) { const h = (LEGEN[1] - LEGEN[0]) / 2, k = e.uhr >= LEGEN[0] + h ? 1 : 0, f = klemm((e.uhr - LEGEN[0] - h * k) / (h * 0.96), 0, 1), g = f * f * (3 - 2 * f), y = P.g + 0.11 + 0.42 * (1 - g); o = (k ? 0.71 : 0.50) + 0.18 * (1 - g) + hebVor(y - m.y); heb(y); }
    else if (r === WERK.heben) { const A = aufzug(P, e.uhr), y = A.y - 0.03; o = Math.max(0.6, -A.q + hebVor(y - m.y)); s = quer(0.7); heb(A.zur > 0.3 ? m.y + 0.7 : y); }
    else if (r === WERK.ziehen) {
      s = quer(1.6); o = 1.12; Q.wie = EXTRA.bwZug; Q.zeit = (e.lauf || 0) + 20; const a = P.ort(0, -o, 0), b = P.ort(0, 0, 0), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, X = m.x + (m.bwx || 0), Z = m.z + (m.bwz || 0), griff = (dh) => { const v = SEILGRIFF[1] + SEILSCHRAEG * dh; return [X + (b[0] - a[0]) / l * v, m.y + SEILGRIFF[0] + dh, Z + (b[2] - a[2]) / l * v]; };
      if (!(e.hand && e.hand.tick === this.V.tick && e.hand.id < u.id)) e.hand = { tick: this.V.tick, id: u.id, oben: griff(0.2), unten: griff(-0.2) };
    } else if (r === WERK.strebe) { const L = strebeLage(P, strebeE(e.uhr)); s = P.s; o = L.o + hebVor(L.h - m.y); heb(L.h); }
    if (LANG[Q.last] && u.anim !== 'carry' && u.anim !== 'walk') { Q.wie = ANIM.idle; Q.zeit = this.zeit; o = -1; } // solange er es noch trägt, steht er damit da. Zu push und knead gibt es keine Haltung mit Last
    const f = this.flug.get(u.id); if (f && Q.wie < 0) heb(m.y + Math.max(0.2, f.y - 0.06)); let zx = 0, zz = 0; if (o >= 0) { const q = P.ort(s, -o, 0); zx = klemm(q[0] - m.x, -0.7, 0.7); zz = klemm(q[2] - m.z, -0.7, 0.7); } this.ruecke(m, zx, zz); return Q;
  }
  // Zum Werkstück und wieder zurück: höchstens in schnellem Schritt, nie in einem Satz. Auch wer mittendrin abbricht, gleitet so auf seinen Platz. m.x in stage.mem ist danach der Ort im Bild, so finden ihn Zeiger und Folgekamera
  ruecke(m, zx = 0, zz = 0) { const dt = this.dt || 0, x = m.bwx || 0, z = m.bwz || 0, l = Math.hypot(zx - x, zz - z), k = l < 2e-3 ? 1 : min(1 - Math.exp(-dt * 11), dt * 3 / l); m.x += m.bwx = x + (zx - x) * k; m.z += m.bwz = z + (zz - z) * k; }
  // Am ersten Aufzug hebt einer von Hand, danach wird gezogen. Es gilt, was das Bild gerade zeigt, nicht der gezählte Fortschritt
  griff(e, u, r) { if (r === WERK.richten) return e.uhr < TEIL.staender ? r : 0; if (r !== WERK.heben && r !== WERK.ziehen) return r; if (e.uhr >= zugzeit(1)) return WERK.ziehen; if (e.hebt && this.V.tick - e.hebt.tick < 3 && e.hebt.id < u.id) return 0; e.hebt = { tick: this.V.tick, id: u.id }; return WERK.heben; }
  // Langes Holz auf der Schulter. Es fliegt nicht und löst sich nicht auf: Vom Stapel wird es in einem Zug auf die Schulter gehoben, mit ihm dreht sich keiner schnell, und erst wenn es richtig liegt, übernimmt es das Bohlwerk
  schulter(u, m, e, Q) {
    const dt = this.dt || 0, L = LANG[u.o.trag] ? u.o.trag : null, da = m.bwT !== undefined && this.V.tick - m.bwTick < 4, war = da ? m.bwT : L, wall = e?.plan ? (() => { const a = e.plan.ort(0, -1, 0), b = e.plan.ort(0, 0, 0); return Math.atan2(b[0] - a[0], b[2] - a[2]); })() : m.yaw; m.bwTick = this.V.tick; const flug = this.flug.has(u.id) || (L && !war); let zeig = L;
    if (!da) m.bwY = m.yaw; const winkel = a => Math.atan2(Math.sin(a), Math.cos(a)), lang = L || war, soll = !L && war ? wall : lang ? u.yaw : m.yaw; let d = winkel(soll - m.bwY); if (lang && abs(d) > 2.5 && m.bwS && Math.sign(d) !== m.bwS) d += m.bwS * 2 * Math.PI; /* wer sich schon dreht, dreht nicht mittendrin zurück */ m.bwS = lang && abs(d) > 0.1 ? Math.sign(d) : 0; const k = (flug ? 7 : lang ? 3.4 : 14) * dt; m.bwY += abs(d) <= k ? d : Math.sign(d) * k;
    if (L && !war && e?.q.h) { let f = this.flug.get(u.id); if (f) f.m.removeFromParent(); const q = e.q, r = (q.d + 1) & 3; f = { m: this.holz(L), t: 0, y: 0, a: [q.h[0], 0, q.h[1]], yaw: Math.atan2(RX[r], RZ[r]) }; f.a[1] = this.V.world.hAt(q.h[0], q.h[1]) + (L === 'staender' ? 0.47 : 0.32); this.wurzel.add(f.m); this.flug.set(u.id, f); } // eben vom Stapel genommen
    if (!L && war) { m.bwH = (m.bwH || 0) + dt; const H = e?.plan && e.q[war === 'staender' ? 'st' : 'v'] !== undefined && abs(winkel(wall - m.bwY)) > 0.05 && m.bwH < 0.7; if (H) zeig = war; else { m.bwH = 0; if (e?.plan && war === 'staender' && e.uhr < TEIL.richten) this.stelle(e, TEIL.richten + 0.004); if (e?.liegt && war === 'strebe' && !e.v && e.q.v) { e.v = 1; e.vt = 0; e.liegt.visible = true; e.liegt.userData.uhr = 0; } } }
    if (zeig && e) (e.haelt ||= {})[zeig] = this.V.tick; m.bwT = zeig; const f = this.flug.get(u.id); m.bwLang = zeig || war ? 0 : (m.bwLang ?? 9) + dt; Q.hart = m.bwLang < 0.4; Q.last = zeig || u.o.trag || null; Q.yaw = m.bwY;
    if (f) { f.tick = this.V.tick; f.t += dt; const g = klemm(f.t / HUBZEIT, 0, 1); if (g >= 1 || !zeig) { f.m.removeFromParent(); this.flug.delete(u.id); return; } const v = g * g * (3 - 2 * g), auf = klemm(g / 0.6, 0, 1), h = auf * auf * (3 - 2 * auf), [q, y, mitte] = LANG[zeig], c = Math.cos(m.bwY), s = Math.sin(m.bwY), X = m.x - q * c + mitte * s, Y = m.y + y, Z = m.z + q * s + mitte * c; f.y = f.a[1] + (Y - f.a[1]) * h - m.y; _a.set(f.a[0] + (X - f.a[0]) * v, f.y + m.y, f.a[2] + (Z - f.a[2]) * v); _q.setFromAxisAngle(_y, f.yaw + winkel(m.bwY - f.yaw) * v); f.m.matrix.compose(_a, _q, _s.set(1, 1, 1)); f.m.matrixWorldNeedsUpdate = true; Q.last = null; }
  }
  stelle(e, uhr) { e.uhr = uhr; e.steht = true; for (const m of e.netze) if (m !== e.liegt) m.userData.uhr = uhr; }
  holz(art) { // dasselbe Stück wie auf der Schulter (LOADS in figures/props.js), mit der Mitte im Ursprung, längs +z
    let g = this.hoelzer[art]; if (!g) { const b = this.V.buf, [, , , l, hb, hd, n] = LANG[art]; b.reset(); b.linie = b.warp = null; b.frame(0, 0, 0); b.w(0, 0, 0, 0); b.m(0); b.a(0.7, 1); zimmern(b, this.C).balken([0, 0, -l / 2], [0, 0, l / 2], hb, hd, EICHE[n], 1); g = this.hoelzer[art] = b.geometry(); b.reset(); b.a(1); b.grain = -1; }
    const m = new THREE.Mesh(g, this.stoff.seil); m.name = 'bau:holz'; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; return m;
  }
  vorplatz(dt, L, jetzt) {
    const V = this.V, w = V.world, b = V.buf, M = this.plaetze; for (const q of L) { const k = this.platzkarte(q); if (!k) continue; let e = M.get(k); if (!e) M.set(k, e = { q, T: new Set(), g: new Map(), f: new Map(), netze: {}, wuchs: q.p > 0.02 ? 1 : 0, geholt: -1, voll: -1, mitten: q.p > 0.02 }); e.T.add(q.i); e.g.set(q.i, q.g || 0); e.f.set(q.i, q.f || 0); e.q = q; e.da = V.tick; }
    for (const [k, e] of M) {
      if (e.da !== V.tick) { // fertig: Was übrig ist, bleibt liegen, bis alle fort sind, und versinkt dann im Gras. Wird dort gebaut, ist es gleich weg
        e.aus = (e.aus || 0) + dt; const j = w.idx(e.q.h[0], e.q.h[1]), voll = w.occ[j] || w.wk[j]; if (e.aus > 11 || voll) { this.weg(Object.values(e.netze)); M.delete(k); continue; } if (e.aus > 8) for (const m of Object.values(e.netze)) { m.position.y = -0.9 * ((e.aus - 8) / 3) ** 2; m.updateMatrix(); }
      } else e.aus = 0;
      let g = 0, f = 0; for (const i of e.T) { g += e.g.get(i) || 0; f += 3 * (e.f.get(i) || 0); } if (e.wuchs < 1) e.wuchs = min(1, e.wuchs + dt / 1.1); e.geholt = e.geholt < 0 ? g : min(g, e.geholt + dt * 20); e.voll = e.voll < 0 ? f : min(f + 1, e.voll + dt * 8);
      for (const was of ['holz', 'haufen']) { if (was === 'haufen' && !e.q.s) continue; if (!e.netze[was]) { if (!e.mitten && jetzt-- <= 0) continue; this.lege(e, was, b); } e.netze[was].userData.uhr = e.wuchs < 1 ? e.wuchs : 1 + (was === 'holz' ? e.geholt : e.voll); } e.mitten = false;
    }
  }
  lege(e, was, b) { const w = this.V.world; b.reset(); b.marken = []; b.stoff = was === 'haufen' ? this.V.stoffZu(e.q.pl) : null; const n = (w.notbau || []).filter(q => this.platzkarte(q) === this.platzkarte(e.q)).length; bauplatz(b, this.C, w, e.q, was, klemm(n, 1, 3)); e.netze[was] = this.netz(stueckNetz(b), 'stueck', 0); b.reset(); }

  // ---------- Ein Bild ----------
  // fest = Sekunden je Bild statt der echten Uhr, für Bildstreifen
  schritt() { if (this.fest !== undefined) return this.fest; const t = performance.now() / 1000, dt = klemm(t - this.letzte, 0, 0.1); this.letzte = t; return dt; }
  bild() { // nach dem Umbau der Blöcke
    const dt = this.schritt(), V = this.V, t0 = performance.now(); this.zeit += dt; for (const Z of this.zuege) {
      if (Z.fertig) { if (!Z.T.some(i => V.stale[i])) { this.weg(Z.netze); this.weg(Z.alt); Z.aus = true; } continue; }
      if (V.tick % 6 === 0 && Z.T.some(i => !Z.nachbar?.has(i) && this.bedroht(i))) { this.schluss(Z); continue; }
      if (Z.neu && (Z.t > -0.05 || performance.now() - t0 < 2)) this.zeichneZug(Z); const vor = Z.t; Z.t += dt; for (const m of Z.netze) m.userData.uhr = Z.t; for (const [x, y, z, t] of Z.wolken || []) if (vor < t + 0.25 && Z.t >= t + 0.25) this.o.staub?.(x, y, z, 0.55);
      if (Z.t > Z.ende) this.schluss(Z);
    } if (this.zuege.some(Z => Z.aus)) this.zuege = this.zuege.filter(Z => !Z.aus); this.flicken(dt * (this.rate || 1)); this.ranken();
  }
  // Efeu, Gras und Moos kommen nicht mit der Mauer: Eine neue Wand bleibt kahl und wird später Kachel um Kachel nachgezeichnet, wenn niemand hinsieht oder nach ein paar Minuten
  ranken() { if (!this.kahl.size || this.V.tick % 90) return; for (const [i, seit] of this.kahl) { const V = this.V, w = V.world; if (!w.wk[i]) { this.kahl.delete(i); continue; } if (this.tiles.has(i)) continue; const alt = this.zeit - seit; if (alt > 25 && (alt > 600 || !this.o?.sieht(i % w.N + 0.5, ((i / w.N) | 0) + 0.5))) { this.kahl.delete(i); V.eine(i); break; } } }
  dispose() { for (const Z of this.zuege) { this.weg(Z.netze); this.weg(Z.alt); } for (const e of this.stellen.values()) { this.weg(e.netze); this.seilWeg(e); } for (const e of this.plaetze.values()) this.weg(Object.values(e.netze)); for (const f of this.flug.values()) f.m.removeFromParent(); for (const k in this.hoelzer) this.hoelzer[k].dispose(); for (const k in this.stoff) this.stoff[k].dispose(); this.wurzel.removeFromParent(); }
}
void WALL_BY_K; void TEIL; void mix;
