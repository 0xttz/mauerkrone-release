// Klänge, die am Bild hängen: Jeder Handgriff klingt genau dann, wenn Axt, Hammer oder Sense in der gezeichneten Bewegung auftreffen, Pfeile zischen vorbei und stecken
// im Boden, nach einem Einschlag bröckelt es nach. Die Simulation bleibt unberührt: Ihre eigenen, nur ungefähr getakteten Arbeitsgeräusche werden hier abgefangen.
//   sfx(e, w, T)  Klangereignis der Simulation. true = hier erledigt, sonst spielt es das Tonwerk wie gehabt
//   event(e, w, T) übrige Ereignisse (Geschosse) · bild(w, v, T, tempo) je Bild · takt(w, v, T) alle halbe Sekunde
// T ist die Bildzeit in Takten (10 je Sekunde), so stimmt alles auch bei Zeitlupe und vierfachem Tempo.
import { TER } from '../data/terrain.js';
import { KINDS } from '../data/kinds.js';
import { BLD } from '../data/buildings.js';
const { min, max, hypot, floor, random } = Math;
const HAND = { chop: 'chop', saw: 'saw', hammer: 'hammer', pick: 'pick', dig: 'dig', reap: 'scythe', pluck: 'pluck', milk: 'milk', stir: 'stir', knead: 'knead', pour: 'pour', sew: 'loom', ernten: 'pluck', binden: 'pluck', brechen: 'pick', dreschen: 'hammer', hacken: 'dig', schaben: 'saw', schleifen: 'saw', wetzen: 'saw', treten: 'knead', stampfen: 'knead', schoepfen: 'pour', tauchen: 'pour', schieben: 'stir' }; // Bewegung → Klang
const ARBEIT = new Set([...Object.values(HAND), 'anvil']), HIEB = new Set(['slash', 'stab', 'smash', 'hew', 'hew2']), SPITZ = new Set(['arrow', 'bolt', 'spear']), ESSE = new Set(['smith', 'armourer']), GEHT = { walk: 0.57, run: 0.75, carry: 0.52 }; // Weg je Fußtritt in Kacheln, falls die Figur ihn nicht selbst nennt (animInfo().gait ist der ganze Schrittzyklus)
const TIERE = new Set(KINDS.beast), WEICH = new Set(['pit', 'bees', 'tourney', 'hamlet']); // Bauten mit Erdboden
const TREFFER = new Set(['clash', 'mail', 'hit', 'smash']);
const gepflastert = (w, i) => { const b = w.occ[i] && w.bld(w.occ[i]), d = b && BLD[b.t]; return w.map.ter[i] === TER.ROCK || !!(d && !(d.field || d.decor || d.job?.k === 'herd' || WEICH.has(b.t))); };

export class Bildklang {
  // spiel(id, { x, z, vol }), info(figur, bewegung, stil) → { dur, hit, hits } in Sekunden (animInfo aus js/render/figures.js)
  constructor(spiel, info) { this.spiel = spiel; this.info = info; this.neu(); }
  neu() { this.hand = new Map(); this.weg = new Map(); this.treffer = new Map(); this.plan = []; this.boegen = []; this.salve = -99; this.panik = -999; this.w = null; this._schr = []; this._da = new Set(); }
  spaeter(T, id, o) { if (this.plan.length < 60) this.plan.push([T, id, o]); }

  sfx(e, w, T) {
    const { id, x, z } = e; if (ARBEIT.has(id) && x !== undefined) for (const u of w.near(x, z, 0.35)) {
      if (HAND[u.anim] && !u.under) return true; // der Handgriff klingt schon vom Bild her
      if (u.mil && HIEB.has(u.anim) && w.t - u.at < 2) { const h = this.info(u.kind, u.anim, u.sc)?.hit ?? 0.3, holz = id === 'chop'; this.spaeter(u.at + h * 10, id, { x, z, vol: e.v }); if (holz && random() < 0.55) this.spaeter(u.at + h * 10, 'splinter', { x, z, vol: 0.5 + 0.4 * random() }); return true; } // Truppen schlagen auf Tor und Mauer ein
    }
    // Einzeltreffer im selben Bild: je Geräusch den nächsten behalten. So erreicht der
    // Aufprall des Fähnleins das Mischpult vor dem gewöhnlichen Klirren der Reihe.
    if (this.w === w && w.vb?.length && TREFFER.has(id) && x != null && z != null) {
      const d = hypot(x - this.blick.x, z - this.blick.z), alt = this.treffer.get(id);
      if (!alt || d < alt.d) this.treffer.set(id, { d, e });
      return true;
    }
    if (id === 'bow') { // viele Schützen zugleich: einmal der ganze Schwarm
      const t = performance.now(), B = this.boegen; B.push([t, x, z]); while (B[0][0] < t - 380) B.shift(); if (B.length >= 8 && T - this.salve > 26) { this.salve = T; this.spiel('volley', { x: B.reduce((s, b) => s + b[1], 0) / B.length, z: B.reduce((s, b) => s + b[2], 0) / B.length, vol: min(1, 0.45 + B.length * 0.03) }); }
    } else if (id === 'stone_hit') { const i = w.idx(x, z); if (w.inside(x, z, 1) && (w.wk[i] || w.occ[i])) { this.spaeter(T + 5 + 7 * random(), 'crumble', { x, z, vol: 0.9 }); if (random() < 0.5) this.spaeter(T + 15 + 9 * random(), 'crumble', { x, z, vol: 0.6 }); } else this.spaeter(T + 3 + 3 * random(), 'arrow_earth', { x, z, vol: 0.7 }); }
    else if (id === 'horn_attack') { let n = 0; for (const u of w.near(x, z, 12)) if (u.mil && !u.crew) n++; if (n >= 8) this.spaeter(T + 24, 'charge', { x, z, vol: min(1, 0.4 + n * 0.02) }); }
    return false;
  }
  event(e, w, T, v) {
    if (e.k !== 'proj' || !SPITZ.has(e.id)) return; const [ax, , az] = e.a, [bx, , bz] = e.b; if (!e.hit && random() < 0.6) this.spaeter(T + e.t, 'arrow_earth', { x: bx, z: bz, vol: 0.3 + 0.2 * random() });
    if (!v || v.dist > 44 || random() < 0.35) return; const dx = bx - ax, dz = bz - az, q = dx * dx + dz * dz || 1, f = max(0, min(1, ((v.x - ax) * dx + (v.z - az) * dz) / q)), X = ax + dx * f, Z = az + dz * f; if (f > 0.12 && f < 0.92 && hypot(X - v.x, Z - v.z) < 7) this.spaeter(T + e.t * f, 'arrow_fly', { x: X, z: Z, vol: 0.55 }); // zischt am Betrachter vorbei
  }
  // vor: So viele Takte früher anstoßen, wie der Ton bis zum Lautsprecher braucht
  bild(w, v, T, tempo, vor = 0) {
    if (this.w !== w) { this.neu(); this.w = w; }
    const P = this.plan;
    if (P.length) {
      let wp = 0;
      for (let i = 0; i < P.length; i++) {
        const q = P[i], t = q[0];
        if (t > T && t < T + 400) P[wp++] = q;
        else if (T - t < 6) this.spiel(q[1], q[2]);
      }
      P.length = wp;
    }
    this.blick = v;
    if (this.treffer.size) {
      if (tempo && !w.over?.stop) for (const { e } of this.treffer.values()) this.spiel(e.id, { x: e.x, z: e.z, vol: e.v });
      this.treffer.clear();
    }
    if (!tempo) return;
    const R = min(30, 7 + v.dist * 0.5), H = this.hand, vx = v.x, vz = v.z;
    const besuche = u => {
      const bau = u.siteJob && this.bau?.(u, T + vor);
      if (bau) { for (const s of bau) if (hypot(s.x - vx, s.z - vz) < R) this.spiel(s.id, { x: s.x, z: s.z, vol: 0.45 }); return; } // Bauleute klingen nach dem, was sie sichtbar tun (construction-gewerke.js)
      const id = HAND[u.anim]; if (id === undefined || u.under || u.inside) return;
      const i = this.info(u.kind, u.anim, u.sc), dur = max(0.3, i?.dur || 1.4), t = max(0, T + vor - u.at) / 10, m = H.get(u.id);
      let n = 0, laut = 1, seit = dur;
      const hits = i?.hits;
      if (hits) { for (let k = 0; k < hits.length; k++) { const h = hits[k][0], l = hits[k][1]; n += floor((t - h) / dur) + 1; const s = ((t - h) % dur + dur) % dur; if (s < seit) { seit = s; laut = l; } } }
      else { const h = i?.hit ?? dur * 0.5; n = floor((t - h) / dur) + 1; seit = ((t - h) % dur + dur) % dur; }
      if (!m || m.at !== u.at) { H.set(u.id, { at: u.at, n, t: T }); return; }
      m.t = T; if (n <= m.n) return; m.n = n;
      const b = id === 'hammer' && u.job ? w.bld(u.job) : null; this.spiel(b && ESSE.has(b.t) ? 'anvil' : id, { x: u.x, z: u.z, vol: 0.5 * laut });
    };
    if (w.forNear) w.forNear(vx, vz, R, besuche); else for (const u of w.units) if (hypot(u.x - vx, u.z - vz) <= R) besuche(u);
    if (v.dist < 26) this.schritte(w, v); else if (this.weg.size) this.weg.clear();
    if (H.size > 400) for (const [k, m] of H) if (T - m.t > 300) H.delete(k);
  }
  // Schritte der drei nächsten Fußgänger, im Takt ihrer gezeichneten Beine: Die Bewegung läuft mit dem Weg, je halber Schrittlänge setzt ein Fuß auf
  schritte(w, v) {
    const N = this._schr; N.length = 0; const vx = v.x, vz = v.z;
    // Drei nächste Fußgänger ohne Sortieren und ohne Hilfsfelder
    let d0 = 8, u0 = null, d1 = 8, u1 = null, d2 = 8, u2 = null;
    const pruef = u => {
      if (!GEHT[u.anim] || u.under || u.inside || TIERE.has(u.kind)) return;
      const d = hypot(u.x - vx, u.z - vz); if (d >= d2) return;
      if (d < d0) { d2 = d1; u2 = u1; d1 = d0; u1 = u0; d0 = d; u0 = u; }
      else if (d < d1) { d2 = d1; u2 = u1; d1 = d; u1 = u; }
      else { d2 = d; u2 = u; }
    };
    if (w.forNear) w.forNear(vx, vz, 8, pruef); else for (const u of w.units) pruef(u);
    const W = this.weg, da = this._da; da.clear(); const winter = w.time().season === 3;
    for (let k = 0; k < 3; k++) {
      const u = k === 0 ? u0 : k === 1 ? u1 : u2; if (!u) break;
      const d = k === 0 ? d0 : k === 1 ? d1 : d2;
      da.add(u.id); const m = W.get(u.id); if (!m) { W.set(u.id, { x: u.x, z: u.z, s: random() }); continue; }
      const s = hypot(u.x - m.x, u.z - m.z); m.x = u.x; m.z = u.z; if (s > 1.5) continue;
      const g = this.info(u.kind, u.anim, u.sc)?.gait; m.s += s / (g ? g / 2 : GEHT[u.anim]); if (m.s < 1) continue; m.s %= 1;
      this.spiel(u.up || gepflastert(w, w.idx(u.x, u.z)) ? 'step_stone' : winter ? 'step_snow' : 'step_dirt', { x: u.x, z: u.z, vol: (u.mil ? 0.9 : 0.7) * (1 - d / 14) });
    }
    for (const id of W.keys()) if (!da.has(id)) W.delete(id);
  }
  takt(w, v, T) { // Volk auf der Flucht
    if (T - this.panik < 450) return; const R = max(14, v.dist * 0.55); let n = 0, X = 0, Z = 0;
    const pruef = u => { if (u.u === 'civ' && u.scare > w.t && !u.inside) { n++; X += u.x; Z += u.z; } };
    if (w.forNear) w.forNear(v.x, v.z, R, pruef); else for (const u of w.units) if (hypot(u.x - v.x, u.z - v.z) < R) pruef(u);
    if (n >= 4) { this.panik = T; this.spiel('panic', { x: X / n, z: Z / n, vol: min(1, 0.4 + n * 0.06) }); }
  }
}
