// Der Fechtboden als Ort: Hof einer alten Burg mit gedieltem Kampfplatz, Laubengang, Fechthaus und einem Stueck Uebungsmauer (Kulisse: fechtboden-requisiten.js, Leute und Tiere: fechtboden-zuschauer.js).
// Eigene kleine Welt mit echter Simulation und eigener Buehne neben der laufenden Partie. Beide teilen sich Grafikmaschine und Kamera:
//   const platz = await Platz.bau(stage, leiter, progress);  platz.zeigen();  … platz.frame(dt, leiter) …  platz.verstecken();
// zeigen() blendet alles aus, was die Hauptbuehne in die Szene gehaengt hat, verstecken() stellt es wieder her. Der Wechsel dauert kein ganzes Bild.
import * as THREE from '../../lib/three.webgpu.js';
import { Stage } from '../stage.js';
import { World } from '../sim/world.js';
import { BLD } from '../data/buildings.js';
import { TER } from '../data/terrain.js';
import { RNG } from '../core/rng.js';
import { fbm } from '../core/noise.js';
import * as BAL from '../data/balance.js';
import { makeBuildMaterial } from '../render/material.js';
import { teamRGB } from '../render/buildings.js';
import { U } from '../render/atmos.js';
import { FechtKamera } from './fechtboden-kamera.js';
import { requisiten } from './fechtboden-requisiten.js';
import { Zuschauer } from './fechtboden-zuschauer.js';

export const N = 84, MITTE = { x: 42, z: 45 }, BODEN = { w: 14, d: 10, y: 0.6 };  // Kartengroesse, Mitte und Mass des Dielenbodens, Hofhoehe
// Feste Orte in Weltkoordinaten. [x, z, yaw?]. Zwischen den beiden Aufstellungen im Hof (x 28 bis 56, z 39 bis 51) muss der Boden frei bleiben
export const ORTE = {
  mitte: [42, 45], rund: [42, 47.7], pfahl: [42.95, 45], pfahl2: [40.25, 45], partner: [39.4, 44.4], scheibe: [49.9, 43.6], feuer: [48.4, 47.8], mauer: [36.4, 41.05, Math.PI], mauer2: [35.1, 41.05], werkbank: [45.6, 41.8, Math.PI / 2], stollen: [32.2, 41.4, Math.PI / 2],
  kampf: { boden: { a: { x: 30, z: 45, yaw: Math.PI / 2 }, b: { x: 54, z: 45, yaw: -Math.PI / 2 } }, mauer: { a: { x: 33, z: 77, yaw: Math.PI }, b: { x: 33, z: 60.5, yaw: 0, up: 1 }, leitern: [[31, 60], [35, 60], [29, 60], [37, 60]] } },
};
const O = { free: true, done: true }, { PI, sin, cos, min, max, hypot, round } = Math;

export function karte() {
  const W = N + 1, h = new Float32Array(W * W), ter = new Uint8Array(N * N), dep = new Uint8Array(N * N), trees = [], r = new RNG(4), ss = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) { const q = max(Math.abs(x - MITTE.x), z > MITTE.z ? (z - MITTE.z + 3) * 0.6 : MITTE.z - 3 - z), v = BODEN.y + ss(21, 34, q) * ((fbm(x / 17, z / 17, 4, 5) - 0.42) * 7 + 0.8); h[z * W + x] = max(0.2, v); }
  for (let z = 3; z < N - 3; z++) for (let x = 3; x < N - 3; x++) { // innen gestampfter Hof, vor der Suedmauer zertretenes Vorfeld, aussen Gras und Wald
    const X = x + 0.5 - MITTE.x, q = max(Math.abs(X), z > MITTE.z ? (z + 0.5 - MITTE.z + 3) * 0.6 : MITTE.z - 3.5 - z), hof = Math.abs(X) < 17 && Math.abs(z + 0.5 - MITTE.z + 3) < 17; if (q < 25) { if (hof) ter[z * N + x] = TER.DIRT; else if (q < 20) ter[z * N + x] = fbm(x / 5, z / 5, 2, 8) > 0.47 || (Math.abs(X) < 2.5 && z > 58) ? TER.DIRT : TER.DRY; continue; }
    const f = fbm(x / 11, z / 11, 3, 9); if (f > 0.5) { ter[z * N + x] = TER.FOREST; if (z < 72 && r.chance(0.34)) trees.push({ x: x + 0.5, z: z + 0.5, k: r.int(6), g: r.range(0.75, 1), s: r.range(0.85, 1.25) }); }
  }
  return { v: 1, name: 'Fechtboden', N, seed: 4, h, ter, dep, trees, starts: [], sites: [], herds: [], packs: [], camps: [], gates: [{ x: 4, z: 4 }], props: [] };
}
export function welt(farbeA = 0, farbeB = 1) {
  const w = new World(karte(), { seed: 11, players: [{ name: 'A', color: farbeA, team: 0, nokeep: true, rank: 8, preset: 'rich', people: 0, stock: false }, { name: 'B', color: farbeB, team: 1, nokeep: true, rank: 8, preset: 'rich', people: 0, stock: false }], settings: { start: BAL.YEAR * 0.43, events: false, crime: false, rats: false, waste: false, illness: false, fire: false, limit: 2000 } });
  w.mission = { noauto: true, goals: [] }; const cx = MITTE.x, cz = MITTE.z - 3, R = 18, put = (t, x, z, rot = 0, o) => w.place(t, 0, round(x), round(z), rot, { ...O, ...o }), G = BLD.gate2.s;
  put('gate2', cx - (G[0] >> 1), cz + R - (G[1] >> 1)); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const s = BLD.towerRd.s[0]; put('towerRd', cx + a * R - (s >> 1), cz + b * R - (s >> 1)); }
  for (let i = -R; i <= R; i++) for (const [x, z] of [[cx + i, cz - R], [cx + i, cz + R], [cx - R, cz + i], [cx + R, cz + i]]) if (!w.canWall(0, 'wall', x, z)) w.setWall(0, 'wall', x, z);
  w.nav.touch(); w.tick(); w.ev.length = 0; w.neben = true; return w;
}
// Spaetsommer, halb fuenf: Die Sonne steht 31 Grad hoch im Westsuedwesten. Sie streift die Figuren von links vorn, faellt schraeg unter das Dach des Laubengangs und leuchtet auch die Aussenseite der Suedmauer aus
const LICHT = { stunde: 17.1, sonne: new THREE.Vector3(-0.80, 0.545, 0.37).normalize(), kraft: 1.04, himmel: 0.92, wolken: 0.16 }, OHNE_WETTER = { overcast: 0, fog: 0, flash: 0, density: 1, set() { }, update() { }, dispose() { } };

export class Platz extends Stage {
  static async bau(stage, leiter, progress = () => { }) {
    const P = new Platz(); P.haupt = stage; P.engine = stage.engine; P.camera = stage.camera; P.conf = { ...stage.conf, daylight: 'day' }; P.Siege = stage.Siege; P.quick = true; P.fixed = LICHT.stunde;
    const F = stage.Flora; if (F) P.Flora = class extends F { constructor(s, w, o) { super(s, w, { ...o, quality: 'low' }); } setQuality() { super.setQuality('low'); } }; // Baeume stehen hier nur hinter Mauern, Gras nur am Rand
    const G = P.scene = new THREE.Group(); G.name = 'Fechtboden'; G.userData.engine = stage.engine; stage.engine.scene.add(G); P.sichtbar = false; const w = leiter.world || welt(); leiter.world = w; P.zeigen();
    const alt = stage.engine.prepare; stage.engine.prepare = async () => { }; // uebersetzt wird erst, wenn alles steht
    try { await P.attach(w, leiter, progress); } finally { stage.engine.prepare = alt; }
    P.weather.dispose(); P.weather = OHNE_WETTER; delete G.userData.weather; P.water.dispose(); P.water = OHNE_WETTER; // im Hof regnet es nie, und Wasser gibt es nur im Trog
    const H = (x, z) => P.terrain.heightAt(x, z), mat = P.mat = makeBuildMaterial({ bump: 0.02 }); P.Y = H(MITTE.x, MITTE.z); P.dinge = requisiten(G, mat, { Y: P.Y, H, ORTE, MITTE, BODEN }); P.leute = new Zuschauer(P, leiter);
    const B = P.buildings, h = B.herds.bind(B); P.gaeste = null; B.herds = (add, a) => { h(add, a); const L = P.gaeste?.(); if (L) for (const q of L) add(...q); for (const q of P.leute.liste()) add(...q); }; // Vorfuehrer, Partner und Zuschauer stehen nicht in der Simulation, sie kommen hier dazu
    P.fx.sun = stage.engine.atmos.sun; P.fx.hemi = stage.engine.atmos.hemi; P.rig = new FechtKamera(stage.camera, { heightAt: H, topAt: (x, z) => max(P.buildings.top(x, z), P.dinge.hoch(x, z)), x: MITTE.x, z: MITTE.z, dist: 5.2, yaw: PI - 0.5, pitch: 0.2 }); P.rig.an(); P.frame(0, leiter, true); await stage.engine.prepare(); return P;
  }
  // Eigenes Licht statt Tageslauf und Wetter
  light() {
    const a = this.engine.atmos; this.hour = LICHT.stunde; a.set(LICHT.stunde, { overcast: 0 }); U.sunDir.value.copy(LICHT.sonne); a.sun.intensity *= LICHT.kraft; a.hemi.intensity *= LICHT.himmel; U.cloudAmt.value = LICHT.wolken; U.season.value.setRGB(1, 1, 1); U.snow.value = U.wet.value = U.night.value = 0; U.wind.value.z = 0.75 + 0.3 * sin(this.time * 0.31) * sin(this.time * 0.17);
  }
  // Glut in der Feuergrube und duenner Rauch aus dem Kamin
  sources(E, w) {
    super.sources(E, w); const [x, z] = ORTE.feuer; if (this.dinge?.grube.visible) E.push({ id: 9e6, kind: 'campfire', x, y: this.Y + 0.05, z, s: 0.34 }); E.push({ id: 9e6 + 1, kind: 'smoke', x: 45.6, y: this.Y + 8.4, z: 31.4, s: 0.7 }); return E;
  }
  // Hoehe unter den Fuessen: auf den Dielen einen Fingerbreit hoeher als der Hof
  boden(x, z) { const h = this.terrain.heightAt(x, z); return Math.abs(x - MITTE.x) < BODEN.w / 2 && Math.abs(z - MITTE.z) < BODEN.d / 2 ? this.Y + 0.02 : h; }
  mauerHoehe() { return this.dinge.mauerHoehe; }
  stoss(was, von, wucht) { this.dinge.stoss?.(was, von, wucht); }
  paar(an) { this.dinge.paar?.(an); } // zweiter Pfahl fuer zwei Schulen nebeneinander
  frame(dt, leiter, still) {
    if (this.sichtbar) this.raeume(); if (this.dinge) { this.dinge.frame(dt); this.dinge.raeum(leiter.art !== 'uebung'); this.leute.frame(dt, leiter); this.dinge.stoffe.forEach((m, i) => { const c = teamRGB(this.world, i); m.userData.team.value.setRGB(c[0], c[1], c[2]); }); } super.frame(dt, leiter, still);
  }
  anpassen(s) { this.conf = { ...s, daylight: 'day' }; if (this.fx) this.fx.blood = !!s.gore; this.ruhe(); }
  // Nur Sonne, Himmelslicht und Himmel bleiben gemeinsam. Jede Buehne hat ihre eigenen sechs Brandlichter, die Zahl der Lichter bleibt also gleich
  raeume() { const S = this.engine.scene, a = this.engine.atmos; for (const o of S.children) if (o.visible && o !== this.scene && o !== a.sky && o !== a.sun && o !== a.hemi && o !== a.sun.target) { o.visible = false; this.weg.push(o); } if (S.userData.weather) { this.wetterAlt = S.userData.weather; delete S.userData.weather; } if (this.rig instanceof FechtKamera) this.camera.userData.view = this.rig.view; } // in jedem Bild: Die Burg hinter dem Menue wird vielleicht gerade erst aufgebaut
  zeigen() {
    if (this.sichtbar) return; this.sichtbar = true; this.weg = []; this.wetterAlt = undefined; this.sichtAlt = this.camera.userData.view; this.raeume(); this.scene.visible = true; this.naturAlt = [U.snow.value, U.wet.value, U.wind.value.z]; this.wxKey = ''; if (this.rig instanceof FechtKamera) this.rig.an();
  }
  verstecken() {
    if (!this.sichtbar) return; this.sichtbar = false; this.scene.visible = false; [U.snow.value, U.wet.value, U.wind.value.z] = this.naturAlt; for (const o of this.weg) o.visible = true; const S = this.engine.scene, h = this.haupt; if (this.wetterAlt) S.userData.weather = this.wetterAlt; else delete S.userData.weather; this.camera.userData.view = h.rig?.view || this.sichtAlt; h.wxKey = ''; h.rig?.update?.(0);
  }
}
