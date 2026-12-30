// Folgekamera: geht einem Menschen nach, von der Übersicht stufenlos bis auf Augenhöhe. Tritt als stage.rig an die Stelle der Spielkamera (camera.js) und versteht dieselben Aufrufe.
//   const k = new FolgeKamera(stage, { frei: () => { … } });   frei = der Spieler hat selbst geschoben oder ist woanders hingesprungen, die Kamera ist schon wieder die alte
//   k.an(id)       folgt, auch von einem zum nächsten            k.aus()        weich zurück auf die Höhe von vorher, an Ort und Stelle
//   k.neueNummer(id)  derselbe Mensch unter neuer Nummer         k.zeige(b)     kurz zu einem Bau hinsehen und wieder zurück
//   k.halte(x, y, z)  das Ziel ist nicht mehr da: innehalten     k.id, k.lief, k.drin (Bau, in dem er gerade steckt, oder 0), k.zeigt (Bau, der gerade gezeigt wird)
// Ab Abstand 12 gelten Neigung und Blickfeld der Spielkamera, darunter sinkt der Blick auf Brusthöhe und wird flach.
// Verstellt ein Haus, ein Fels oder ein Stamm länger als 0,6 s die Sicht, füllt ein Dach das Bild oder bliebe nur ein Platz dicht vor dem Gesicht, sucht sie sich eine freie Seite. Sein Weg ist bekannt, also weicht sie meistens schon vorher aus. Die Kamera selbst steht nie in Wand, Dach, Baum oder Boden.
import * as THREE from '../../lib/three.webgpu.js';
import { clamp, lerp, smooth, angleLerp } from '../core/math.js';
import { CameraRig, LIMITS } from './camera.js';
import { Raum } from './folge-raum.js';
import { Dachblick, sichtGriffe, verstellteGriffe } from './folge-griff.js';
import { U } from './atmos.js';
import { KRONE } from '../data/terrain.js';
import { SPEEDS } from '../data/balance.js';
import { BLD } from '../data/buildings.js';
import { ausblick, hatVor } from '../sim/ausblick.js';

const offen = b => BLD[b.t]?.walk === 'open' || !!BLD[b.t]?.flat; // Auf Feldern und Höfen verschwindet er dort, wo er gerade steht, nicht an der Tür des Betriebs
export const NAH = 2.3, SITZ = 6; // so nah geht es, und so nah geht es von selbst
const { PI, floor, sin, cos, atan2, exp, log, max, min, abs, hypot, tan } = Math, GRAD = PI / 180, ease = t => t * t * t * (t * (t * 6 - 15) + 10), weg = (rate, dt) => 1 - exp(-rate * dt), dreh = (a, b) => angleLerp(0, b - a, 1);
const ARM = 3.5, dicht = d => min(d * 0.75, max(ARM, d * 0.55)); // näher als das rückt sie ihm nicht, nur weil etwas im Weg ist
const feder = (o, k, ziel, w, dt) => { const v = 'v' + k, y = o[k] - ziel, q = ((o[v] || 0) + w * y) * dt, e = exp(-w * dt); o[k] = ziel + (y + q) * e; o[v] = ((o[v] || 0) - w * q) * e; }; // fährt an und rollt aus, schwingt bei keiner Bildrate über
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _p = new THREE.Vector3();
const HOEHE = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5], LUFT = [[1, 2.2], [0.8, 1.6], [0.6, 1.1], [0.4, 0.7], [0.22, 0.35]], NULL = [0, 0];
const SACHT = 6 /* Kacheln je Sekunde: schneller hebt und rückt sie nur, wenn sie sonst in einer Wand steckte */, VERSTELLT = 0.6, STUFEN = [0, 0.32, 0.7, 1.05, -0.2], RAHMEN = [[-0.8, 0.5], [-0.1, 0.62], [0.7, 0.5], [-0.85, -0.05], [0.3, 0.12], [0.85, -0.05], [-0.5, -0.6], [0.45, -0.6]], FLUEGEL = 2.12, TAKT = 0.12, HUB = 9, STEIGT = 5.5, STAMM = [0.26, 0.31, 0.18, 0.26, 0.47, 0.23], FELS = { boulder: [0.62, 0.8], block: [0.6, 0.9], ore: [0.6, 0.9] }, BUSCH = { saum: [1.25, 2.2, 1.2], jungwuchs: [0.8, 2.8, 2.5], hochgras: [0.55, 1.3, 1.3] }; // STAMM: Halbmesser am Fuß je Baumart (TREES), so dick wie gezeichnet. BUSCH: Halbmesser, Höhe, Höhe der letzten Form

export class FolgeKamera {
  constructor(stage, { frei = null } = {}) {
    this.stage = stage; this.camera = stage.camera; this.frei = frei; this.lief = false; this.id = 0; this.wunsch = SITZ; this.view = { x: 0, y: 0, z: 0, dist: 40, yaw: 0, tilt: 0, pitch: 0.8 }; this.boden = { y: 0, dist: 40 }; this.reduced = false; this.moveId = 0;
    this.raum = new Raum({ w: null, boden: (x, z) => this.alt.heightAt(clamp(x, 0, this.alt.N), clamp(z, 0, this.alt.N)), netz: b => stage.buildings.modell(b).geo, hoch: b => stage.buildings.topOf(b), stand: b => stage.buildings.standhoehe?.(b), geruest: b => stage.buildings.geruest?.(b), rad: b => this._rad(b), natur: (x, z, R) => [...this._natur(x, z, R), ...(stage.buildings.feldsicht?.natur(x, z, R) || [])], laub: (x, z, R) => [...this._laub(x, z, R), ...(stage.buildings.feldsicht?.laub(x, z, R + 1) || [])] }); // Waldbäume, Gartenbäume und Feldfrüchte über Kopfhöhe zählen gleich
  }
  // Die Flügel einer Mühle drehen sich in einer Scheibe vor der Haube. Im Netz des Hauses kommen sie nicht vor
  _rad(b) { if (b.t !== 'mill' || b.prog < 0.85) return null; const a = this.stage.buildings.modell(b).anchors?.sails?.[0]; if (!a) return null; const w = (b.rot || 0) * PI / 2, c = cos(w), s = sin(w), z = a.z + 0.06; return { x: b.cx + a.x * c + z * s, y: b.y + a.y, z: b.cz - a.x * s + z * c, nx: s, nz: c, r: FLUEGEL }; }
  // Alles, was außer Häusern im Weg stehen kann, mit der Größe, in der es gezeichnet wird
  _natur(x, z, R) {
    const F = this.stage.flora, L = []; if (!F) return L; const H = F.herd;
    for (let i = 0; i < H.n; i++) if (H.def[i] >= 0 && H.def[i] < KRONE.length && H.sc[i] > 0.12 && H.fall[i] < 0.3 && abs(H.x[i] - x) < R && abs(H.z[i] - z) < R) L.push({ i, x: H.x[i], y: H.y[i], z: H.z[i], r: STAMM[H.def[i]] * H.sc[i], h: 9 * H.sc[i] });
    for (const p of F.props) { const q = FELS[p.name], s = q && abs(p.x - x) < R && abs(p.z - z) < R && H.sc[p.i]; if (s > 0.15) L.push({ x: p.x, y: H.y[p.i], z: p.z, r: q[0] * s, h: q[1] * s }); } return L;
  }

  _laub(x, z, R) {
    const F = this.stage.flora, L = [], w = R + 9; if (!F) return L; const H = F.herd; for (let i = 0; i < H.n; i++) { const k = H.def[i], s = H.sc[i]; if (k < 0 || s < 0.25 || abs(H.x[i] - x) > w || abs(H.z[i] - z) > w) continue; const K = KRONE[k], f = H.fall[i]; if (K && f > 0.3) { for (const q of [0.15, 0.5, 0.85]) { const a = (K[1] + (K[2] - K[1]) * q) * s, r = K[0] * s * (q > 0.6 ? 0.7 : 1); L.push({ i, x: H.x[i] + sin(H.dir[i]) * sin(f) * a, y: H.y[i] + cos(f) * a + r * 0.4, z: H.z[i] + cos(H.dir[i]) * sin(f) * a, r, h: r }); } continue; } /* gefällt: Die Krone liegt am Boden */ if (K) { L.push({ i, x: H.x[i], y: H.y[i] + (K[1] + K[2]) / 2 * s, z: H.z[i], r: K[0] * s, h: (K[2] - K[1]) / 2 * s }); if (!k) L.push({ i, x: H.x[i], y: H.y[i] + 1.5 * s, z: H.z[i], r: 2.6 * s, h: 2.2 * s }); /* Fichten tragen ihren Rock bis zum Boden */ continue; } const q = BUSCH[H.defs[k]?.name]; if (q) { const h = (H.form[i] >= (q === BUSCH.saum ? 2 : 1) ? q[2] : q[1]) * s / 2; L.push({ i, x: H.x[i], y: H.y[i] + h, z: H.z[i], r: q[0] * s, h }); } } return L;
  }
  // Was an Laub zwischen Kamera und Mensch steht oder der Kamera vor der Linse hängt, wird zum Schleier
  _lichte(dt) {
    if ((this.lichtT = (this.lichtT || 0) - dt) > 0) return;
    this.lichtT = this.griffe ? 0.06 : 0.12;
    if (this.schau || this.c.dist > 24 || !this.p) return this._blass(null, null);
    const M = new Set(), P = new Set(), k = this.camera.position, p = this.p, blass = q => q.f ? P.add(q.f) : M.add(q.i);
    for (const t of [0, 0.7]) this.raum.kegel(p.x + p.vx * t, p.y + 0.7, p.z + p.vz * t, k.x + p.vx * t, k.y, k.z + p.vz * t, blass);
    if (this.griffe) {
      // Beim Bücken liegen die Hände unter dem Sichtkegel zur Brust.
      for (const [x, y, z] of this.griffe) {
        const dx = k.x - x, dy = k.y - y, dz = k.z - z, d = hypot(dx, dy, dz) || 1;
        this.raum.dickicht(x, y, z, dx / d, dy / d, dz / d, d, blass);
      }
      this.dach.pruefe(this.raum, this.griffe, k, this.time);
    } else if (this.dach.offen.size && !this.drin && this.c.dist < 9) {
      // Erst schließen, sobald der Rückweg aus dem Schatten des Dachs führt.
      this.dach.pruefe(this.raum, [[p.x, p.y + 0.7, p.z]], k, this.time, true);
    }
    this._blass(M.size ? M : null, P);
  }
  _blass(wald, feld) {
    const S = this.stage;
    if (S.flora) S.flora.folge = wald;
    // Beim Pflücken darf der Baum in Griffweite nicht mit den Reihen davor
    // verschwinden. Vor dem Menschen bleibt ein Schleier, seitlich mehr Laub.
    let ziel = null, staerke = 1;
    if (feld?.size && this.griffe) {
      const u = S.world.unit(this.id);
      if (u.anim === 'pluck' || u.anim === 'griff') {
        const p = this.p, x = p.x + 0.48 * sin(this.blick), z = p.z + 0.48 * cos(this.blick);
        let abstand = 0.31;
        for (const f of feld) {
          const d = hypot(f.x - x, f.z - z);
          if (d < abstand) { abstand = d; ziel = f; }
        }
        if (ziel) {
          const k = this.camera.position, dx = k.x - p.x, dz = k.z - p.z;
          const vor = ((ziel.x - p.x) * dx + (ziel.z - p.z) * dz) / (hypot(dx, dz) || 1);
          staerke = 0.12 + 0.63 * smooth(-0.15, 0.42, vor);
        }
      }
    }
    S.buildings?.feldsicht?.setze(feld, ziel, staerke);
  }

  // ---------- Antreten und abtreten ----------
  an(id) {
    const S = this.stage; if (!S.world || (!this.lief && !(S.rig instanceof CameraRig))) return false; // Fotomodus und Zwischenszenen haben ihre eigene Kamera
    if (!this.lief) {
      const A = this.alt = S.rig, t = A.t, c = A.c; this.heim = { dist: t.dist, tilt: t.tilt }; this.lief = true; A.nach = null; A.anchor = null; A.ride = null; this.reduced = A.reduced; this.raum.w = S.world; this.raum.x = -1e9;
      this.c = { x: c.x, y: c.y, z: c.z, dist: c.dist, yaw: c.yaw, tilt: c.tilt, arm: 1, heb: 0, seite: 0, lift: c.lift, hub: 0, enge: 1, auf: 0 }; this.t = { dist: this.wunsch, yaw: c.yaw, tilt: 0 }; this.trauma = 0; this.time = 0;
      S.rig = this; this.camera.userData.view = this.boden;
    }
    this.id = id; this.p = null; this.versatz = { x: 0, y: 0, z: 0 }; this.drin = 0; this.vorDerTuer = 0; this.voll = this.ruhe = this.vorT = 0; this.ruht = null; this.zeigt = 0; this.schau = null; this.hand = 0; this.zu = 0; this.besser = 0; this.pruefT = 0; this.armZ = 1; this.hebZ = 0; this.frisch = true; this.stau = 0; this.eil = 1; this.offenT = 0;
    this.dach = new Dachblick(); this.boden.dachschnitt = this.dach.offen; this.lichtT = 0;
    this._ziel(0); if (!this.p) { this.aus(); return false; }
    this.griffe = !this.drin && this.t.dist < 9 && sichtGriffe(S, id, this.p);
    this._sammle(); this.t.yaw = this._suche(this.c.yaw, true); this._reise(); this.update(0); return true;
  }
  neueNummer(id) { this.id = id; }
  // Zurück an die Spielkamera. ziel: nichts = an Ort und Stelle auf die alte Höhe, 'hand' = der nächste Aufruf kommt vom Spieler
  aus(ziel) {
    if (!this.lief) return; this.lief = false; this.id = 0; this.zeigt = 0; const S = this.stage, A = this.alt, k = this.camera, c = this.c, V = S.flora?.material?.userData.voll; if (V) V.value = 0; this._blass(null, null); if (S.rig !== this) return;
    const von = { p: k.position.clone(), q: k.quaternion.clone(), fov: k.fov, near: k.near }, d = max(LIMITS.near, c.dist); A.reduced = this.reduced; Object.assign(A.c, { x: c.x, z: c.z, dist: d, yaw: c.yaw, tilt: this.heim.tilt, lift: 0 }); A.c.y = A._floor(c.x, c.z, d); Object.assign(A.t, { x: c.x, z: c.z, dist: ziel === 'hand' ? this.heim.dist : d, yaw: c.yaw, tilt: this.heim.tilt }); A._bound(A.t, A.t.dist);
    A.ride = A.anchor = A.target = null; A.trauma = 0; S.rig = A; k.userData.view = A.view; if (ziel !== 'hand') A.goto(c.x, c.z, { dist: this.heim.dist, yaw: c.yaw, tilt: this.heim.tilt, secs: 1.25 });
    if (this.reduced) return; let t = 0; if (ziel === 'hand') A.glide = 3.6;
    // Aus der Nähe erst nach oben, dann zurück: So geht es über die Dächer und nicht hindurch
    A.nach = dt => { t = min(1, t + dt / 0.95); const e = ease(t), h = ease(min(1, t * 1.45)); if (t >= 1) { A.nach = null; A.glide = 9; k.near = clamp(A.c.dist * 0.05, 0.5, 5); k.updateProjectionMatrix(); return; } _p.copy(k.position); k.position.lerpVectors(von.p, _p, e); k.position.y = max(lerp(von.p.y, _p.y, h), min(_p.y, max(S.buildings.top(k.position.x, k.position.z), A.heightAt(clamp(k.position.x, 0, A.N), clamp(k.position.z, 0, A.N))) + 0.5)); k.quaternion.slerpQuaternions(von.q, _q.copy(k.quaternion), e); k.fov = lerp(von.fov, k.fov, e); k.near = lerp(von.near, k.near, e * e); k.updateProjectionMatrix(); k.updateMatrixWorld(); };
  }
  // Der Spieler greift ein: erst die alte Kamera zurück, dann gilt sein Griff
  _los(f, ...a) { this.aus('hand'); this.alt[f](...a); this.frei?.(); }

  // ---------- Was die Bedienung ruft ----------
  pan(x, z) { if (x || z) this._los('pan', x, z); }
  // Zwei Finger auf dem Trackpad zittern und laufen nach. Erst ein deutliches Schieben löst die Kamera, der Nachlauf einer Geste von vorher nie
  panPx(x, y) {
    const n = performance.now(), S = this.schub ||= { n: 0, x: 0, y: 0 }, neu = n - S.n > 140; S.n = n; if (neu) { S.x = S.y = 0; S.alt = n - (this.seit || 0) < 260; } if (S.alt) return; S.x += x; S.y += y; if (hypot(S.x, S.y) > 26) { S.x = S.y = 0; this._los('panPx', x, y); }
  }
  zoomAt(f) { if (!(f > 0)) return; this.seit = performance.now(); if (this.schub) this.schub.n = this.seit, this.schub.alt = true; this.moveId++; if (this.schau) this._zurueck(); const t = this.t; t.dist = clamp((this.reise ? this.reise.dist ?? t.dist : t.dist) * f, NAH, LIMITS.far); if (this.reise) this.reise.dist = undefined; this.wunsch = min(t.dist, 14); }
  rotate(a) { this.moveId++; this.t.yaw += a; this.hand = 9; this.zu = 0; }
  tilt(a) { this.moveId++; const b = this._neigung(this.t.dist, 0); this.t.tilt = clamp(b + this.t.tilt + a, this.t.dist < 9 ? 0.03 : 0.3, LIMITS.pitchMax) - b; this.hand = 9; }
  goto(x, z, o = {}) { this.aus('hand'); this.alt.goto(x, z, { dist: this.heim.dist, ...o }); this.frei?.(); }
  follow(f) { this.aus(); this.alt.follow(f); this.frei?.(); }
  shake(a, x, z) { if (this.reduced) return; if (x !== undefined) a *= 1 - smooth(6, 40, hypot(x - this.c.x, z - this.c.z)); this.trauma = min(0.6, this.trauma + a); }
  ground(px, py) { return this.alt.ground(px, py); }
  get heightAt() { return this.alt.heightAt; } get N() { return this.alt.N; }

  // Kurz zu Haus oder Arbeitsplatz hinsehen
  zeige(b) { const [x, z] = this.stage.world.door(b), g = max(b.w, b.d), a = atan2(b.cx - x, b.cz - z); this.zeigt = b.id; this.schau = { x: b.cx, z: b.cz, y: b.y, dist: 8 + g * 2.1, yaw: a + (dreh(a, this.c.yaw) < 0 ? -0.5 : 0.5), t: 3.6, vor: { yaw: this.t.yaw, tilt: this.t.tilt } }; this.t.tilt = 0; this._reise(); }
  _zurueck() { const s = this.schau; if (!s) return; this.schau = null; this.zeigt = 0; this.t.yaw = s.vor.yaw; this.t.tilt = s.vor.tilt; this._reise(); }
  halte(x, y, z) { if (this.schau) this._zurueck(); this.ruht = { x: x ?? this.p.x, y: y ?? this.p.y, z: z ?? this.p.z }; this.hebZ = max(this.hebZ, 0.2); this.zu = 0; }

  // ---------- Wo ist er? ----------
  // Die geglättete Lage aus stage.mem. Wer nicht im Bild ist, wird dort nicht weitergerechnet, dann zählt die Simulation
  // Bauleute stehen im Bild woanders als in der Rechnung (construction-gewerke.js) und decken manchmal noch das Dach des Hauses, in dem sie schon wohnen: Es gilt das Bild
  _amBau(u) { const S = this.stage, m = u && S.mem.get(u.id); return m?.bau && S.time - m.t < 0.25 ? m.bau : null; }
  _ziel(dt) {
    const S = this.stage, w = S.world, u = w.unit(this.id), a = S.game?.alpha || 0, m = u && S.mem.get(u.id), p = this.p; let x, y, z, vx = 0, vz = 0; if (this.ruht) ({ x, y, z } = this.ruht); else if (!u) return;
    else {
      const innen = (u.inside || u.under) && !S.buildings.gehalten?.has(u.id), da = m && S.time - m.t < 0.25; this.drin = innen ? u.inside || -1 : 0; this.blick = da ? m.yaw : u.yaw;
      if (innen && p) { const b = u.inside && w.bld(u.inside); if (b && this.vorDerTuer !== b.id && !offen(b)) { const { x, z } = p; const { y } = p; [p.x, p.z] = w.door(b); p.y = w.hAt(p.x, p.z); this._satz(x - p.x, z - p.z, y - p.y); } p.vx = p.vz = p.hx = p.hz = 0; return; } // Er ist hinter der Tür: Die Kamera wartet davor
      if (innen) { const b = u.inside && w.bld(u.inside); [x, z] = b && !offen(b) ? w.door(b) : [u.x, u.z]; y = w.hAt(x, z); } else if (da) ({ x, y, z } = m); else { x = lerp(u.ox, u.x, a); y = lerp(u.oy, u.y, a); z = lerp(u.oz, u.z, a); }
    }
    if (!p) { const s = u && !this.drin && !this._amBau(u) && !S.game?.paused ? 10 * SPEEDS[S.game?.speed ?? 2] : 0, a = u ? (u.x - u.ox) * s : 0, b = u ? (u.z - u.oz) * s : 0, l = max(0.4, hypot(a, b)); this.p = { x, y, z, vx: a, vz: b, hx: a / l, hz: b / l }; return; } if (dt > 1e-4) { vx = (x - p.x) / dt; vz = (z - p.z) / dt; const weit = hypot(x - p.x, z - p.z); if (hypot(vx, vz) > 9 * max(1, this.stage.game?.speed > 3 ? 2 : 1) && weit > 0.2) { vx = p.vx; vz = p.vz; if (weit > 5) this._reise(); else this._satz(p.x - x, p.z - z, abs(p.y - y) > 0.5 ? p.y - y : 0); } const k = weg(7, dt); p.vx += (vx - p.vx) * k; p.vz += (vz - p.vz) * k; const h = weg(1 / 1.5 * max(1, this.eil), dt), l = max(0.4, hypot(p.vx, p.vz)); p.hx += (p.vx / l - p.hx) * h; p.hz += (p.vz / l - p.hz) * h; } p.x = x; p.y = y; p.z = z;
  }
  // Er steht auf einmal ein Stück weiter (Tür, Turm): Der Blick gleitet hin, statt zu springen
  _satz(x, z, y = 0) { const o = this.versatz; o.x += x; o.z += z; o.y += y; }
  _reise() { const c = this.c, p = this.schau || this.p; if (this.reduced) { this.reise = null; this.sprung = true; return; } const l = hypot(p.x - c.x, p.z - c.z), D = this.schau?.dist ?? this.t.dist; this.reise = { a: { ...c }, t: 0, secs: clamp(0.95 + l / 45 + abs(log(D / c.dist)) * 0.36 + abs(dreh(c.yaw, this.t.yaw)) * 0.15, 0.8, 2.6), hop: max(0, min(70, l * 0.55) - max(c.dist, D), this._quer(p, l, D)) }; }
  // Aus der Nähe zum Nächsten: Liegt ein Haus dazwischen, geht es darüber hinweg
  _quer(p, l, D) {
    const c = this.c, d = max(c.dist, D), R = this.raum; if (l < 1.2 || d > 14 || !R.w) return 0; const X = p.x - c.x, Z = p.z - c.z; R.sammle(c.x + X / 2, c.z + Z / 2, min(40, l / 2 + d + 4)); this.sammelT = 0; const n = max(3, Math.ceil(l / 0.8)), y = (c.y + p.y) / 2 + 0.7 + sin(this._neigung(d, 0)) * d;
    for (let i = 1; i < n; i++) { const a = angleLerp(c.yaw, this.schau?.yaw ?? this.t.yaw, i / n), k = cos(this._neigung(d, 0)) * d; if (R.fest(c.x + X * i / n - sin(a) * k, y, c.z + Z * i / n - cos(a) * k, 0.3, true) || R.fest(c.x + X * i / n, y, c.z + Z * i / n, 0.3, true)) return max(0, min(15, 8.5 + l * 0.3) - d); } return 0;
  }

  // ---------- Freie Sicht ----------
  _neigung(d, tilt) { const g = d >= LIMITS.near ? lerp(0.64, 1, smooth(LIMITS.near, LIMITS.far, d)) : lerp(0.12, 0.64, clamp(log(d / NAH) / log(LIMITS.near / NAH), 0, 1) ** 1.35); return clamp(g + tilt, 0.03, LIMITS.pitchMax); }
  _sammle() { const p = this.schau || this.p; this.raum.sammle(p.x, p.z, min(18, max(this.c.dist, this.t.dist) + 5)); this.sammelT = 0; }
  // Wo ist er in t Sekunden? Nach dem Weg und den Handgriffen, die er vor sich hat, sonst geradeaus
  _vor(t) {
    const p = this.p, w = this.stage.world, u = w.unit(this.id); if (!u || this.drin || this.ruht || t <= 0) return [p.x, p.y, p.z];
    const T = SPEEDS[this.stage.game?.speed ?? 2] || 1, v = max(hypot(p.vx, p.vz), 1.5 * T), B = this._amBau(u), o = B ? B.heim && this._heimweg(B, u, max(v, 2.3 * T), t, T) /* am Bau selbst ist sein Weg in der Rechnung nicht der, den man sieht */ : ausblick(w, u, p.x, p.z, v, t, T); if (!o) { const s = min(t, 1.2); return [p.x + p.vx * s, p.y, p.z + p.vz * s]; }
    return [o[0], p.y + w.hAt(...o) - w.hAt(p.x, p.z), o[1]];
  }
  // Fertig am Bau: Er läuft erst auf seiner eigenen Spur dorthin, wo ihn die Rechnung schon hat, und dann mit ihr weiter
  _heimweg(B, u, v, t, T) {
    let { x, z } = this.p; const L = B.spur; for (let i = 0; i <= L.length; i += 2) { const [X, Z] = i < L.length ? [L[i], L[i + 1]] : [u.x, u.z], d = hypot(X - x, Z - z); if (d > v * t) return [x + (X - x) * v * t / d, z + (Z - z) * v * t / d]; x = X; z = Z; t -= d / v; } return ausblick(this.stage.world, u, x, z, v, t, T) || [x, z];
  }
  // Hat er noch etwas vor, das ihn von der Stelle bringt?
  _zieht() { const u = this.stage.world.unit(this.id); return !!u && !(this._amBau(u)?.heim === false) && hatVor(u) && (!!u.path || (!this.drin && !this.ruht)); }
  // Wo stünde die Kamera? Er steht nicht in der Bildmitte, das macht an Dachkanten viel aus. Zurück kommen Ort, Blickpunkt, halbe Bildbreite und halbe Bildhöhe in seiner Entfernung
  _ort(x, y, z, yaw, neig, d) {
    const cp = cos(neig), sy = sin(yaw), cy = cos(yaw), hh = tan(this._weite(d) * GRAD / 2) * d, hw = hh * (this.camera.aspect || 1.7), s = 0.13 * smooth(16, 6, d) * hw, fx = x - cy * s, fz = z + sy * s, fy = y + this._hoch(d); return [fx - sy * cp * d, fy + sin(neig) * d, fz - cy * cp * d, fx, fy, fz, hw, hh];
  }
  // Anteil 0 bis 1, zu dem ein Blick aus dieser Richtung verstellt ist, und wie weit der Arm reichen darf. Steht das Hindernis weit genug weg, rückt sie davor
  _sicht(x, y, z, yaw, neig, d) {
    const [X, Y, Z] = this._ort(x, y, z, yaw, neig, d), R = this.raum, nah = dicht(d); let q = 0, f = 1, dx, dy, dz, L; for (const h of [0.5, 0.92]) { L = hypot(X - x, Y - y - h, Z - z); dx = (X - x) / L; dy = (Y - y - h) / L; dz = (Z - z) / L; const weit = min(L, 17), s = R.strahl(x, y + h, z, dx, dy, dz, weit); if (s >= weit - 0.05) continue; q += s > nah + 0.3 ? 0.1 : 0.5 - 0.15 * s / nah; f = min(f, max(1.5, s - 0.3) / L); }
    if (!q && R.fest(X, Y, Z, 0.2)) q = 0.3; const l = L * f; if (R.F.length) { const t = R.dreht(x, y + 0.92, z, dx, dy, dz, l + 0.4); if (t < l + 0.4) q += l - t < 2.8 ? 0.5 : 0.15; } q += min(0.4, 0.09 * R.dickicht(x, y + 0.92, z, dx, dy, dz, l + 0.6)); return [q, f];
  }
  // Wie viel vom Bild füllen Dächer und Wände, die näher stehen als er? 0 bis 1, was dicht vor der Linse hängt, zählt fast doppelt. O = _ort(…), bei k < 1 mit eingezogenem Arm
  _fuell(O, yaw, neig, k = 1) {
    const R = this.raum, [cx, cy_, cz, fx, fy, fz, hw, hh] = O, X = fx + (cx - fx) * k, Y = fy + (cy_ - fy) * k, Z = fz + (cz - fz) * k, sp = sin(neig), cp = cos(neig), sy = sin(yaw), cy = cos(yaw); let n = 0;
    for (const [a, b] of RAHMEN) { const r = a * hw * k, h = b * hh * k, vx = fx - cy * r + sy * sp * h - X, vy = fy + cp * h - Y, vz = fz + sy * r + cy * sp * h - Z, l = hypot(vx, vy, vz), w = l * 0.72, t = min(R.bau(X, Y, Z, vx / l, vy / l, vz / l, w), R.dreht(X, Y, Z, vx / l, vy / l, vz / l, w)); if (t < w) n += 0.6 + 0.6 * (1 - t / w); } return min(1, n / RAHMEN.length);
  }
  _bild() { const p = this.p, k = this.camera.position, d = this.c.dist, v = this.view, O = this._ort(p.x, p.y, p.z, v.yaw, v.pitch, d); O[0] = k.x; O[1] = k.y; O[2] = k.z; return this._fuell(O, v.yaw, v.pitch); }
  // Blickfeld und Höhe des Blickpunkts: aus der Übersicht der Boden, aus der Nähe die Brust
  _weite(d) { return d >= LIMITS.near ? lerp(LIMITS.fovNear, LIMITS.fovFar, smooth(LIMITS.near, 60, d)) : lerp(45, LIMITS.fovNear, smooth(NAH, LIMITS.near, d)); }
  _hoch(d) { return lerp(0.68, 0, smooth(4, 14, d)); }
  // Beste Seite. Zählt: freie Sicht jetzt und auf seinem weiteren Weg, kein Dach vor der Linse, wenig Drehung, hinter oder schräg vor ihm, Sonne im Rücken
  _suche(von, erst, tuer) {
    const p = this.p, d = this.t.dist, s = U.sunDir.value, sonne = atan2(-s.x, -s.z), hell = clamp(s.y * 3, 0, 1) * (1 - U.night.value), nah = smooth(12, 7, d), h = hypot(p.hx, p.hz), geht = h > 0.45 || (tuer === undefined && this._zieht()), r = h > 0.45 ? atan2(p.hx, p.hz) : this.blick ?? 0; if (d > 40) return von;
    const O = (geht ? (erst ? [1.2, 2.2, 3.2, 4.2] : [0.7, 1.5, 2.5, 3.6]) : [0]).map(t => this._vor(t)), L = []; { const f = O.filter(o => !this.raum.umbaut(...o)); if (f.length && f.length < O.length) O.splice(0, 9, ...f); } // Geht er durchs Haus, zählt, wo er wieder herauskommt
    for (let i = 0; i < 16; i++) for (const heb of STUFEN) {
      const yaw = von + (i % 2 ? 1 : -1) * ((i + 1) >> 1) * PI / 8, neig = this._neigung(d, this.t.tilt + heb), rel = abs(dreh(r, yaw)), seite = tuer !== undefined ? 6 * smooth(0.7, 1.5, abs(dreh(tuer, yaw))) : h > 0.45 ? (rel < 0.95 ? 0.05 * rel : rel > 2 && rel < 2.8 ? 0.12 : 0.3) : rel > 1.7 && rel < 2.9 ? 0 : rel < 1 ? 0.28 : 0.15;
      const [q, l] = this._sicht(...O[0], yaw, neig, d); L.push({ i, heb, yaw, neig, l, n: 3.2 * q + (erst ? 0.5 : 0.85) * abs(dreh(von, yaw)) / PI + 0.75 * abs(heb) + max(0, heb - 0.5) * 0.7 + nah * seite + 0.32 * hell * nah * (1 - cos(dreh(sonne, yaw))) / 2 });
    }
    // Die aussichtsreichsten genauer ansehen, dazu immer das Bleiben
    L.sort((a, b) => a.n - b.n); const F = L.slice(0, 14), da = L.find(k => !k.i && k.heb === this.hebZ) || L.find(k => !k.i); if (!F.includes(da)) F.push(da);  let B = null;
    for (const k of F) {
      for (let j = 1; j < O.length; j++) k.n += [0, 1.9, 1.3, 0.8][j] * this._sicht(...O[j], k.yaw, k.neig, d)[0];
      const o = this._ort(...O[0], k.yaw, k.neig, d);
      let v = this._fuell(o, k.yaw, k.neig, k.l);
      if (v > 0.25) for (const [n, ab] of [[0.75, 0.13], [dicht(d) / d, 0.2]]) if (k.l > n + 0.05) {
        // Unter der Traufe nur näher rücken, wenn die Kamera dort auch
        // Platz hat. Sonst hebt sie sich direkt in das Dach vor der Person.
        const [x, y, z, , fy] = o;
        // Der seitliche Bildversatz schrumpft zusammen mit dem Arm (_stelle).
        if (this.raum.fest(lerp(O[0][0], x, n), lerp(fy, y, n), lerp(O[0][2], z, n), 0.3, true)) continue;
        const e = this._fuell(o, k.yaw, k.neig, n) + ab;
        if (e < v) { v = e; k.l = n; }
      }
      k.n += 1.7 * v + (O[2] ? 0.9 * this._fuell(this._ort(...O[2], k.yaw, k.neig, d), k.yaw, k.neig, k.l) : 0);
      if (this.griffe && hypot(O[0][0] - p.x, O[0][2] - p.z) < 0.25) {
        const [x, y, z, , fy] = o;
        k.n += 1.15 * verstellteGriffe(this.raum, this.griffe, lerp(p.x, x, k.l), lerp(fy, y, k.l), lerp(p.z, z, k.l));
      }
      // Die echte Linse wurde unter dem Dach hochgedrückt. Wenn das Bild
      // dabei voll blieb, dieselbe flache Sicht nicht immer wieder wählen.
      if (!erst && this.voll > 0.55 && this.c.auf > 0.35 && abs(dreh(this.c.yaw, k.yaw)) < 0.45 && k.heb < this.c.heb + 0.3)
        k.n += 1.7 * this.voll;
      if (!erst && abs(dreh(von, k.yaw)) > 0.6) k.n += 0.7 * this._sicht(...this._vor(geht ? 0.4 : 0), von + dreh(von, k.yaw) / 2, k.neig, d)[0];
      if (!B || k.n < B.n) B = k;
    }
    this.note = B.n; this.bleibt = da.n; this.hebZ = B.heb; this.armZ = max(B.l, min(1, dicht(d) / d)); return B.yaw; // lieber einen Augenblick hinter etwas als dicht vor dem Gesicht
  }
  // Auf die neue Seite. Steht unterwegs ein Haus, geht es in einem Bogen über das Dach und nicht hindurch, oder andersherum, wenn dort weniger im Weg ist
  _herum(yaw) {
    const c = this.c, d = c.dist, q = dreh(c.yaw, yaw); this.t.yaw = yaw; this.bogen = null; if (this.reduced || abs(q) < 0.2 || d > 24) return; const A = this._bogen(q), B = A.n > 0.9 && abs(q) > 1.1 ? this._bogen(q - Math.sign(q) * 2 * PI) : A, G = B.n < A.n - 0.4 ? B : A;
    if (G.max > 0.05 || G !== A) this.bogen = { a: c.yaw, q: G.q, H: G.H, h: G.max, t: 0, secs: G.secs, zeit: G.vor + G.secs, vor: G.vor };
  }
  // Der Weg dorthin, während er weitergeht: wie hoch muss sie zu welcher Zeit sein, damit nichts im Weg steht und kein Dach das Bild füllt? n = wie unschön das wird
  _bogen(q) {
    const c = this.c, d = c.dist, secs = 0.8 + abs(q) * (abs(q) > PI ? 0.55 : 0.75), n = Math.ceil(secs / TAKT), H = []; let voll = 0, top = 0;
    for (let i = 0; i <= n; i++) {
      const t = secs * i / n, o = this._vor(t), a = c.yaw + q * ease(i / n), neig = this._neigung(d, this.t.tilt + lerp(c.heb, this.hebZ, smooth(0, 1.3, t))), O = this._ort(...o, a, neig, d), k = lerp(c.arm, this.armZ, smooth(0, this.armZ < c.arm ? 0.8 : 1.6, t)); /* Höhe und Arm sind selbst noch unterwegs */ for (const j of [0, 1, 2]) O[j] = O[j + 3] + (O[j] - O[j + 3]) * k; const y = O[1]; let h = 0; while (h < HUB && this.raum.fest(O[0], y + h, O[2], 0.4, true)) h += 0.4;
      let v = 1; if (i && i < n) { const h0 = h; let b = h; for (; h < min(HUB, h0 + 2.5); h += 0.5) { O[1] = y + h; const e = this._fuell(O, a, atan2(O[1] - O[4], cos(neig) * d * k)); if (e < v - 0.05) { v = e; b = h; } if (v < 0.35) break; } h = b; voll += max(0, v - 0.3) * TAKT; } H.push(h); top = max(top, h);
    }
    // Sie steigt und sinkt nie schneller als STEIGT und ist rechtzeitig oben
    for (let i = 1; i <= n; i++) H[i] = max(H[i], H[i - 1] - STEIGT * TAKT); for (let i = n - 1; i >= 0; i--) H[i] = max(H[i], H[i + 1] - STEIGT * TAKT); return { q, H, max: top, secs, vor: min(0.7, H[0] / STEIGT), n: voll * 2.4 + top * 0.3 + secs * 0.35 };
  }
  _pruefe(dt) {
    const p = this.p, c = this.c, d = c.dist; this.sammelT += dt; if (this.sammelT > (this.raum.roh ? 0.05 : 0.7) || hypot(p.x - this.raum.x, p.z - this.raum.z) > 2.5) this._sammle(); this.hand = max(0, this.hand - dt); this.pruefT -= dt; if (this.pruefT > 0 || this.drin || this.reise || this.bogen || d > 40 || this.hand > 7.5) return; // wer gerade selbst dreht, dem fällt niemand in den Arm
    const n = 0.1 - min(0, this.pruefT); this.pruefT = 0.1;
    const k = this.camera.position, X = k.x - p.x, Z = k.z - p.z, geht = hypot(p.vx, p.vz) > 0.4 || this._zieht(); let q = 0; for (const h of [0.92, 0.5]) { const Y = k.y - p.y - h, l = hypot(X, Y, Z) || 1, w = min(l, 17); if (this.raum.strahl(p.x, p.y + h, p.z, X / l, Y / l, Z / l, w) < w - 0.05) q += 0.5; } const Y = k.y - p.y - 0.7, l = hypot(X, Y, Z) || 1; q += min(0.4, 0.1 * this.raum.dickicht(p.x, p.y + 0.7, p.z, X / l, Y / l, Z / l, l + 0.6)); // Laub wird zum Schleier (_lichte) und zählt darum wenig
    // Bei einer längeren Arbeit am selben Platz genügt schon die verdeckte
    // Werkzeughand. Auf dem Weg und bei kurzen Übergaben bleibt der Blick ruhig.
    if (this.griffe && !this.hand && hypot(p.vx, p.vz) < 0.3 && verstellteGriffe(this.raum, this.griffe, k.x, k.y, k.z)) {
      q += 0.5;
      // Bei wiederholten Schlägen ist die Hand nur beim Auftreffen kurz
      // hinter dem Pfosten. Früh ausweichen, falls die Arbeit noch andauert.
      const o = this.stage.world.unit(this.id)?.q?.[0];
      if (!this.ruhe && o?.[0] === 'do' && o[2] >= 12) this.zu += n;
    }
    // Auch ein Dach, das das halbe Bild füllt, oder ein Platz dicht vor seinem Gesicht ist keine Aussicht
    const bild = d < 14 ? this._bild() : 0; this.voll += (bild - this.voll) * (bild > 0.6 ? 0.7 : 0.4); const eng = l < min(ARM, d * 0.6) - 0.15, zu = (q > 0.45 || this.voll > 0.4 || eng) && !(q > 0.45 && this._zieht() && this.raum.umbaut(p.x, p.y, p.z)); this.sieht = q <= 0.45; this.zu = zu ? this.zu + n * (this.voll > 0.55 ? 2 : 1) : this.voll > 0.27 && !this.ruhe ? this.zu + n * 0.25 : max(0, this.zu - 2 * n);
    this.ruhe = max(0, this.ruhe - n); if (this.zu >= (this.ruhe ? 1.4 : VERSTELLT) / min(2, this.eil)) { const y = this._suche(c.yaw); this.ruhe = q > 0.45 || eng || abs(dreh(y, c.yaw)) > 0.2 ? 3 : 7; /* eben erst gewechselt oder nichts Besseres gefunden: nicht gleich wieder */ this._herum(y); this.zu = this.besser = 0; this.hand = 0; this.offenT = 0; return; }
    // Gleich verschwindet er für länger: rechtzeitig ausweichen, wenn es anderswo deutlich besser ist
    this.vorT -= n; if (geht && d < 24 && !this.hand && !this.ruht && this.ruhe < 1.5 && this.vorT <= 0) { this.vorT = 0.3; const neig = this._neigung(d, this.t.tilt + this.hebZ); let m = 0; for (const t of [0.7, 1.3, 1.9, 2.6]) { const o = this._vor(t); if ((this._sicht(...o, this.t.yaw, neig, d)[0] > 0.45 || (d < 14 && t < 2 && this._fuell(this._ort(...o, this.t.yaw, neig, d), this.t.yaw, neig, this.armZ) > 0.5)) && !this.raum.umbaut(...o)) m++; } if (m > 1) { const { hebZ, armZ } = this, y = this._suche(this.t.yaw); if (this.note < this.bleibt - 0.7) { this.ruhe = 3; this._herum(y); this.zu = this.besser = this.offenT = 0; return; } this.hebZ = hebZ; this.armZ = armZ; this.vorT = 0.6; } }
    // Eine Wand schiebt sich dazwischen, aber davor ist Platz genug: vor die Wand rücken
    { const neig = this._neigung(d, this.t.tilt + this.hebZ), cp = cos(neig), O = geht ? [this._vor(0.3), this._vor(0.9)] : [[p.x, p.y, p.z]], dx = -sin(this.t.yaw) * cp, dz = -cos(this.t.yaw) * cp, dy = sin(neig), a = max(...O.flatMap(o => [0.92, 0.5].map(h => this.raum.bau(o[0], o[1] + h, o[2], dx, dy, dz, d)))); if (a < d - 0.05 && a > dicht(d) + 0.3) { this.armZ = min(this.armZ, (a - 0.35) / d); this.offenT = 0; } }
    // Fast senkrecht von oben ist nur eine Notlösung: Bald noch einmal suchen, ob es inzwischen anderswo tiefer geht
    this.steil = d < 14 && this.view.pitch > 1.02 && !this.hand && !this.ruht ? (this.steil || 0) + n : 0; if (this.steil > 1.1) { this.steil = 0; const { hebZ, armZ } = this, y = this._suche(this.t.yaw); if (this.note < this.bleibt - 0.15 || this.hebZ < hebZ - 0.1) { this.ruhe = 3; this._herum(y); this.zu = this.besser = this.offenT = 0; return; } this.hebZ = hebZ; this.armZ = armZ; }
    // Wieder Platz? Dann zurück auf die gewünschte Höhe und Entfernung
    if (this.armZ < 1 || this.hebZ !== 0) { const N = this._neigung(d, this.t.tilt), [r, l] = this._sicht(p.x, p.y, p.z, this.t.yaw, N, d); this.offenT = r < 0.1 && l === 1 && (!geht || this._sicht(...this._vor(1.2), this.t.yaw, N, d)[0] < 0.25) && this._fuell(this._ort(p.x, p.y, p.z, this.t.yaw, N, d), this.t.yaw, N) < 0.3 ? this.offenT + n : 0; if (this.offenT > 1.2) { this.armZ = 1; this.hebZ = 0; } }
    // Aus der Nähe geht sie mit herum, wenn er lange genug in eine Richtung läuft, in die sie ihm nicht nachsieht
    if (d < 9 && !this.hand && !this.ruht && hypot(p.hx, p.hz) > 0.75) { const rel = abs(dreh(atan2(p.hx, p.hz), this.t.yaw)); this.besser = rel > 1.25 && (rel < 1.9 || rel > 2.85) ? this.besser + n : 0; if (this.besser > 2.2 / min(2, this.eil)) { this.besser = 0; this._herum(this._suche(c.yaw)); } } else this.besser = 0;
  }

  // ---------- Ein Bild ----------
  update(dt) {
    if (!this.lief) return; dt = min(dt, 0.1); this.time += dt; const S = this.stage, c = this.c, t = this.t, A = this.alt; this.raum.wachse(); this._ziel(dt); const p = this.schau || this.p; if (this.schau && !this.reise && (this.schau.t -= dt) <= 0) { this._zurueck(); return this.update(0); }
    this.griffe = !this.schau && !this.reise && !this.drin && !this.ruht && c.dist < 9 && sichtGriffe(S, this.id, p);
    if (!this.schau) this._pruefe(dt); else if (this.sammelT > 0.3) this._sammle(); else this.sammelT += dt;
    // Vierfaches Tempo: etwas mehr Abstand, sonst rast das Bild
    const v = hypot(this.p.vx, this.p.vz); this.eil += (clamp(v / 1.7, 1, 2.4) - this.eil) * weg(1.2, dt); if (this.ruht) t.yaw += dt * 0.045;
    const drin = this.drin && !this.schau, D = this.schau ? this.schau.dist : max(t.dist * (t.dist < 10 ? this.eil : 1), drin || this.ruht ? min(5.2, max(t.dist, 5.2)) : 0), yaw = this.schau ? this.schau.yaw : t.yaw, heb = this.schau ? 0 : this.hebZ + (drin ? 0.12 : 0), arm = this.schau ? 1 : this.armZ;
    if (drin && this.vorDerTuer !== this.drin) { this.vorDerTuer = this.drin; const b = this.drin > 0 && S.world.bld(this.drin); if (b) { this._sammle(); this._herum(this._suche(c.yaw, false, offen(b) ? undefined : atan2(b.cx - this.p.x, b.cz - this.p.z))); this.hand = this.zu = 0; } } else if (!drin && !this.schau) this.vorDerTuer = 0;
    const gy = lerp(p.y, A._floor(p.x, p.z, D), smooth(8, 20, D)), R = this.reise;
    if (R && dt) {
      // Er läuft während der Anfahrt weiter: Ist seine Ankunft von dort nicht zu sehen, gleich eine andere Seite nehmen
      if (!this.schau && !this.drin && R.t < 0.7 && (R.p = (R.p ?? 0.3) - dt) < 0) { R.p = 0.25; const s = R.secs * (1 - R.t) + 0.2, [q] = this._sicht(...this._vor(s), t.yaw, this._neigung(t.dist, t.tilt + this.hebZ), t.dist); if (q > 0.3) t.yaw = this._suche(t.yaw, true); }
      R.yaw = R.yaw === undefined ? yaw : R.yaw + dreh(R.yaw, yaw) * weg(4, dt);
      R.t = min(1, R.t + dt / R.secs); const k = ease(R.t), a = R.a; c.x = lerp(a.x, p.x, k); c.z = lerp(a.z, p.z, k); c.y = lerp(a.y, gy, k); c.yaw = angleLerp(a.yaw, R.yaw, k); c.dist = exp(lerp(log(a.dist), log(D), k)) + R.hop * sin(PI * k) ** 2; c.tilt = lerp(a.tilt, t.tilt, k); c.heb = lerp(a.heb, heb, k); c.arm = lerp(a.arm, arm, k); c.seite = lerp(a.seite, 1, k); if (R.t >= 1) { this.reise = null; t.yaw = this.schau ? t.yaw : c.yaw + dreh(c.yaw, t.yaw); if (this.schau) this.schau.yaw = c.yaw; this.vyaw = 0; }
    } else if (dt) {
      const nachT = this.schau ? 0 : 1 / 11, m = weg(11, dt); const o = this.schau ? { x: 0, y: 0, z: 0 } : this.versatz; feder(this.versatz, 'x', 0, 4.5, dt); feder(this.versatz, 'y', 0, 4.5, dt); feder(this.versatz, 'z', 0, 4.5, dt); c.x += (p.x + o.x + (this.schau ? 0 : this.p.vx * nachT) - c.x) * m; c.z += (p.z + o.z + (this.schau ? 0 : this.p.vz * nachT) - c.z) * m; c.y += (gy + o.y - c.y) * weg(6, dt); const L = { d: log(c.dist), vd: c.vdist }; feder(L, 'd', log(D), performance.now() - (this.seit || 0) < 900 ? 9 : 3.5, dt); c.dist = exp(L.d); c.vdist = L.vd; c.tilt += (t.tilt - c.tilt) * weg(8, dt); feder(c, 'heb', heb, 3, dt); feder(c, 'arm', arm, arm < c.arm ? 5 : 2.2, dt); c.seite += (1 - c.seite) * weg(3, dt);
      // Gedreht wird von Hand sofort, von selbst wie auf Schienen: anfahren, höchstens 80 Grad je Sekunde, ausrollen
      const q = dreh(c.yaw, yaw), G = this.bogen, vor = c.yaw, takt = G?.t; if (G && !this.hand && !this.schau) { G.t = min(1, G.t + dt / G.zeit); const T = G.t * G.zeit - G.vor, k = clamp(T / G.secs, 0, 1), i = clamp((T + 0.2) / G.secs, 0, 1) * (G.H.length - 1) /* die Feder hängt etwas nach */, j = floor(i), soll = lerp(G.H[j], G.H[min(j + 1, G.H.length - 1)], i - j); c.yaw = G.a + G.q * ease(k); feder(c, 'hub', soll, 9, dt); this.vyaw = 0; if (G.t >= 1) this.bogen = null; } else if (this.hand > 8 || (this.hand && abs(q) < 0.02)) { c.yaw += q * weg(10, dt); this.vyaw = 0; } else { const Y = { a: 0, va: this.vyaw || 0 }; feder(Y, 'a', q, 3.1, dt); this.vyaw = clamp(Y.va, -1.5, 1.5); c.yaw += clamp(Y.a, -1.5 * dt, 1.5 * dt); }
      // Da wäre eine Wand: erst warten, bis sie hoch genug ist, dann weiterdrehen
      this.stau = max(0, (this.stau || 0) - dt); if (c.yaw !== vor && !this.hand && !this.schau && c.dist < 14 && this._drin(c.yaw) && !this._drin(vor)) { this.stau = 0.3; c.yaw = vor; this.vyaw *= 0.5; if (G) { G.t = takt; this.bogen = G; } }
    } else if (this.sprung) { this.sprung = false; Object.assign(c, { x: p.x, y: gy, z: p.z, dist: D, yaw, tilt: t.tilt, heb, arm, seite: 1 }); }
    if (!this.bogen || R || this.hand) { this.bogen = null; feder(c, 'hub', 0, 4.5, dt); } this._stelle(dt); this._lichte(dt); this.dach.takt(dt, this.time); if (this.trauma > 0) { A._quake.call(this, dt); }
    const V = S.flora?.material?.userData.voll; if (V) V.value = c.dist > 11.5 ? 0 : 0.85 * smooth(11.5, 6, c.dist);
  }
  // Stünde sie bei dieser Drehung in einem Haus?
  _drin(yaw) { const c = this.c, R = this.raum, k = c.arm * c.enge; if (!R.w) return false; const [X, Y, Z, fx, fy, fz] = this._ort(c.x, c.y, c.z, yaw, this._neigung(c.dist, c.tilt + c.heb), c.dist); return R.fest(fx + (X - fx) * k, fy + (Y - fy) * k + c.auf + (c.hub || 0) + c.lift * k, fz + (Z - fz) * k, 0.14, true); }
  // Versatz seines Orts in t Sekunden, nach seinem Weg. Auf der Anfahrt zählt, wohin die Kamera gerade fliegt
  _hin(dt) {
    const c = this.c, p = this.p, M = this.vorM ||= new Map(); M.clear(); const vx = dt ? (c.x - (this.cx ?? c.x)) / dt : 0, vz = dt ? (c.z - (this.cz ?? c.z)) / dt : 0; this.cx = c.x; this.cz = c.z; if (this.reise || this.schau || !p) return t => [vx * t, vz * t];
    return t => { if (!t) return NULL; let o = M.get(t); if (!o) { const q = this._vor(t); M.set(t, o = [q[0] - p.x, q[2] - p.z]); } return o; };
  }
  // Um so viel muss sie höher, damit über dem Boden und den Dächern zwischen ihr und ihm Luft bleibt
  _hebe(fx, fy, fz, yaw, p, d) {
    const A = this.alt, n = A.N, sy = sin(yaw), cy = cos(yaw), cp = cos(p), sp = sin(p); let need = 0;
    for (const [q, gap] of LUFT) { const l = cp * d * q, x = fx - sy * l, z = fz - cy * l; if (x < -8 || z < -8 || x > n + 8 || z > n + 8) continue; let h = A.heightAt(clamp(x, 0, n), clamp(z, 0, n)); if (q > 0.7 && A.topAt) h = max(h, A.topAt(x, z)); need = max(need, (h + gap - fy - sp * d * q) / q); } return need;
  }
  _stelle(dt) {
    const c = this.c, k = this.camera, A = this.alt, v = this.view, w = smooth(9, 13, c.dist), n = A.N, sy = sin(c.yaw), cy = cos(c.yaw), asp = k.aspect || 1.7, fov = this._weite(c.dist); let p = this._neigung(c.dist, c.tilt + c.heb), d = c.dist * lerp(c.arm, 1, smooth(26, 40, c.dist));
    // Ganz nah steht er links der Mitte, rechts liegt die Tafel
    const hoch = this._hoch(c.dist), s = 0.13 * smooth(16, 6, c.dist) * c.seite * d * tan(fov * GRAD / 2) * asp, fx = c.x - cy * s, fz = c.z + sy * s, fy = c.y + hoch;
    // Wo ist er gleich, und wie steht die Kamera dann? Alles, was ihr im Weg sein wird, zählt schon jetzt
    const Q = this.bogen, rest = Q ? abs(Q.a + Q.q - c.yaw) : abs(dreh(c.yaw, this.t.yaw)), dreht = this.stau ? Math.sign(dreh(c.yaw, this.t.yaw)) : Q ? (Q.t * Q.zeit > Q.vor ? Q.q / Q.secs * 1.4 : 0) : this.vyaw || 0, gier = t => (t ? c.yaw + clamp(dreht * t, -rest, rest) : c.yaw), hin = this._hin(dt);
    // Höhe über Dächern und Hügeln: Was in anderthalb Sekunden im Weg steht, hebt sie schon ein wenig, was in einer halben kommt, ganz. So steigt sie an einer Dachkante gleichmäßig, statt zu springen
    let need = 0; if (w > 0) for (const t of dt ? HOEHE : [0]) { const [ox, oz] = hin(t), k = 1 - smooth(0.45, 1.6, t), a = gier(t); if (k > 0) need = max(need, k * this._hebe(fx + ox, fy, fz + oz, a, p, d)); } need *= w;
    if (dt) { const h = c.lift, m = SACHT * dt; feder(c, 'lift', need, need > h ? 6 : 2.4, dt); if (abs(c.lift - h) > m) { c.vlift = Math.sign(c.lift - h) * SACHT; c.lift = h + Math.sign(c.lift - h) * m; } } else { if (!c.lift) c.lift = need; c.vlift = 0; }
    // Nie in Wand, Dach, Fels oder Boden: den Arm einziehen, bis Platz ist. Im Voraus mit etwas Luft weich, zur Not sofort
    // Bei vierfachem Tempo reicht nach dem ersten Schritt die Zeit vor der
    // Traufe nicht mehr zum Steigen. Schon im Stand den geplanten Weg lesen.
    const schnell = SPEEDS[this.stage.game?.speed ?? 2] > 2;
    const cp = cos(p), sp = sin(p), hub = c.hub || 0, R = this.raum, rasch = schnell ? 1 : smooth(1.2, 1.8, this.eil);
    const waechst = clamp(c.vdist || 0, 0, 1.2), ort = (l, h = 0, t = 0) => { const a = gier(t), [hx, hz] = t ? hin(t) : NULL, ox = lerp((this.p?.vx || 0) * t, hx, rasch), oz = lerp((this.p?.vz || 0) * t, hz, rasch); return [fx + ox - sin(a) * cp * l, fy + sp * l + (c.lift + hub) * (l / d) + h, fz + oz - cos(a) * cp * l]; }; let l = d; if (d < 24 && R.w) {
      const zu = (o, r, t, grob) => R.fest(o[0], o[1], o[2], r, grob), passt = (r, t, grob, von = d) => { let q = von; while (q > 0.9 && zu(ort(q, grob ? c.auf : 0, t), r, t, grob)) q -= 0.12; return q; };
      let arm = 1, auf = 0; const a = this.reise ? passt(0.3, 0, true) : min(passt(0.3, 0), ...[0.4, 0.8].map(t => { const g = Math.exp(waechst * t); return passt(0.25, t, false, d * g) / g; })), flug = this.reise && d > 3.4; if (a < d || flug) { if (a < max(d * 0.62, min(ARM, d * 0.9)) || flug) { for (const [t, e] of this.reise ? [[0, 0], [0, 1.2], [0, 2.6]] : [[0, 0], [0.4, 0], [0.8, 0]]) while (auf < 6.5 && zu(ort(max(2, d - e), auf, t), 0.3, t, true)) auf += 0.4; if (auf >= 6.5) auf = 0; } if (!auf && a < d) arm = a / d; }
      if (dt) { feder(c, 'enge', arm, arm < c.enge ? 6 : 2.2, dt); feder(c, 'auf', auf, auf > c.auf ? (schnell ? 11 : 7) : 2.2, dt); } else { c.enge = arm; c.auf = auf; c.venge = c.vauf = 0; } l = d * clamp(c.enge, 0.1, 1); const b = passt(0.1, 0, true, l); if (b < l - 0.02) { // Der kürzere Weg hinaus: nach oben oder heran. Steckt sie wirklich in Wand oder Dach, geht es sofort, kommt sie einer Wand nur zu nah oder den Flügeln in die Quere, ohne Sprung
        let h = 0; while (h < 4 && zu(ort(l, c.auf + h), 0.1, 0, true)) h += 0.1; const hoch = dt && h < l - b, v = dt ? SACHT * dt : 99, raus = q => { if (hoch) c.auf += min(h, q); else l = max(b, l - q); }, a0 = c.auf, l0 = l, drin = () => { const o = ort(l, c.auf); return R.fest(o[0], o[1], o[2], 0.03, true, false); };
        if (drin()) raus(99); else { raus(v); if (drin()) { c.auf = a0; l = l0; raus(99); } } if (hoch) c.vauf = max(c.vauf || 0, 0); else { c.enge = l / d; c.venge = 0; }
      }
    } else if (dt) { feder(c, 'enge', 1, 2.2, dt); feder(c, 'auf', 0, 2.2, dt); l = d * clamp(c.enge, 0.1, 1); } else { c.enge = 1; c.auf = 0; }
    let [x, y, z] = ort(l, c.auf); const g = A.heightAt(clamp(x, 0, n), clamp(z, 0, n)); y = max(y, max(g, -0.25) + lerp(0.28, 1, w)); if (l < 1.5) y += (1.5 - l) * 0.7; if (l !== d || c.lift + hub + c.auf > 0.01 || y !== ort(l, c.auf)[1]) p = atan2(y - fy, max(0.2, cp * l));
    k.position.set(x, y, z); _e.set(-p, c.yaw + PI, 0); k.quaternion.setFromEuler(_e); const near = clamp(l * 0.05, 0.1, 5); if (abs(fov - k.fov) > 1e-3 || abs(near / k.near - 1) > 0.03) { k.fov = fov; k.near = near; k.updateProjectionMatrix(); } k.updateMatrixWorld();
    Object.assign(v, { x: c.x, y: c.y, z: c.z, dist: c.dist, yaw: c.yaw, tilt: c.tilt, pitch: p }); const B = this.boden; B.y = min(c.y, y - 0.2); B.dist = max(c.dist, 6); if (c.dist < 14) B.far = lerp(52, c.dist * 2.1 + 8, smooth(6, 14, c.dist)); else delete B.far;
  }
  // Wer der Kamera vor die Linse läuft, wird durchsichtig, statt das Bild zu füllen. Für stage.actors, o.fade
  linse(id, x, z) { if (id === this.id) return 0; const k = this.camera.position; return 1 - smooth(0.35, 1.05, hypot(x - k.x, z - k.z)); }
}
