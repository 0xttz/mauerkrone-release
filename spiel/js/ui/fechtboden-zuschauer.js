// Leben auf dem Fechtboden: Meisterin Walpurgis, zwei Lehrlinge, die Magd mit dem Besen, Hund und Huehner. Zum Schaukampf kommen Zuschauer aus dem Fechthaus ans Gelaender.
//   const Z = new Zuschauer(platz, leiter);  je Bild Z.frame(dt, R);  Z.liste() → Zeilen fuer FigureView.add: [art, x, y, z, yaw, ANIM.x, t, { team, seed, id, … }]
// Alle Leute gehen auf eigenen Beinen: Wer woanders hin soll, bekommt einen Weg. Nur wenn die Kamera ganz woanders ist, stehen sie gleich dort. Der Kampfplatz (x 28 bis 56, z 39 bis 51) bleibt frei.
import { ANIM } from '../data/kinds.js';
import { animInfo } from '../render/figures.js';
import { teamRGB } from '../render/buildings.js';
import { RNG } from '../core/rng.js';
import { GANG } from './fechtboden-requisiten.js';

const { PI, sin, cos, min, max, hypot, atan2, abs } = Math, ID = 9.2e6, dreh = (a, b, k) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return a + d * k; };
const HAND = GANG.vorn - 0.34, FLUR = (GANG.vorn + GANG.hinten) / 2 - 0.1; // am Handlauf, im Gang
// Plaetze: Schaukampf auf dem Boden, Zweikampf (die Bildmitte hinter den Fechtern bleibt frei), Kampf an der Mauer. Dritte Zahl: Blickrichtung, sonst zum Geschehen
const ORT = {
  boden: [[30.4, HAND], [31.2, HAND], [32.6, HAND], [33.35, HAND], [35.7, HAND], [36.5, HAND], [37.45, HAND], [41.3, HAND], [42.2, HAND], [43.6, HAND], [45.0, HAND], [46.4, HAND], [51.0, HAND], [51.85, HAND], [57.75, 41.4], [57.8, 43.1], [57.75, 46.2], [26.2, 41.3], [26.25, 43.2]],
  duell: [[36.5, HAND], [37.35, HAND], [38.35, HAND], [46.5, HAND], [47.3, HAND], [51.4, HAND]],
  mauer: [[41.1, 65.6], [41.2, 66.5], [41.5, 67.3], [41.25, 68.3], [41.4, 69.2], [42.1, 66.1], [42.2, 68.6]],
};
const VOLK = ['peasant', 'peasantF', 'tanner', 'peasant', 'peasantF', 'child', 'nightman', 'peasant', 'smith', 'peasantF', 'priest', 'peasant', 'child', 'peasantF', 'monk', 'peasant', 'peasantF', 'smith', 'peasant'];

class Wesen {
  constructor(nr, art, x, z, yaw, o = {}) { this.art = art; this.x = x; this.z = z; this.yaw = this.blick = yaw; this.anim = 'idle'; this.zt = 0; this.weg = []; this.v = o.v || 1.5; this.da = 1; this.zuck = 0; this.warte = 0; this.o = { id: ID + nr, seed: o.seed ?? (nr * 0.377) % 1, scale: o.scale || 1, team: null, carry: null, fade: 0 }; this.zeile = [art, x, 0, z, yaw, 0, 0, this.o]; }
  tu(a) { if (this.anim !== a) { this.anim = a; this.zt = 0; } }
  schau(x, z) { this.blick = atan2(x - this.x, z - this.z); }
  geh(...P) { this.weg = P; return this; }
  // Einen Schritt weiter auf dem Weg. true, solange unterwegs
  lauf(dt, a = 'walk', v = this.v) {
    const p = this.weg[0]; if (!p) return false; const dx = p[0] - this.x, dz = p[1] - this.z, q = hypot(dx, dz), s = v * dt; if (q <= s || q < 1e-3) { this.x = p[0]; this.z = p[1]; this.weg.shift(); return this.weg.length > 0; } this.x += dx / q * s; this.z += dz / q * s; this.blick = atan2(dx, dz); this.tu(a); return true;
  }
}

export class Zuschauer {
  constructor(platz, leiter) {
    this.platz = platz; this.r = new RNG(23); this.uhr = 0; this.L = []; this.aus = []; this.lage = ''; this.treffer = 0; this.fest = 0; this.sieger = null; this.sah = -9; let n = 0; const neu = (...a) => { const w = new Wesen(n++, ...a); this.L.push(w); return w; };
    this.meisterin = neu('lady', 49.15, 38.86, PI * 1.12, { seed: 0.62, v: 1.2 }); this.meisterin.heim = [49.15, 38.86]; this.meisterin.nick = 0;
    this.lehr = [neu('child', 54.55, 36.55, PI / 2, { seed: 0.12, scale: 1.30, v: 1.9 }), neu('child', 55.45, 36.75, -PI / 2, { seed: 0.86, scale: 1.24, v: 1.9 })]; this.lt = 0;
    this.magd = neu('peasantF', 33.6, 38.82, PI / 2, { seed: 0.30, v: 1.3 }); this.magd.r = 1; this.hund = neu('dog', 50.25, 38.80, PI * 1.25, { seed: 0.31, v: 0.9 }); this.hund.bis = 14; this.hund.ruht = true;
    this.huhn = [[54.2, 33.6], [56.0, 33.0], [55.0, 34.2], [26.9, 38.4], [25.9, 38.2]].map(([x, z], i) => { const h = neu('chicken', x, z, i * 1.7, { v: 0.5 }); h.feld = i < 3 ? [53.2, 32.2, 57.0, 35.0] : [25.4, 38.0, 27.3, 38.8]; h.bis = i; return h; });
    this.volk = []; for (let i = 0; i < VOLK.length; i++) { const w = new Wesen(40 + i, VOLK[i], 0, 0, PI, { seed: (i * 0.618 + 0.13) % 1, scale: VOLK[i] === 'child' ? 1.05 : 0.97 + 0.05 * ((i * 0.37) % 1), v: 1.45 + (i % 4) * 0.12 }); w.da = 0; w.fuer = i % 3 === 0 ? 'b' : i % 3 === 1 ? 'a' : null; w.eig = (i * 0.73) % 1; this.volk.push(w); this.L.push(w); }
    this.dauer = { hieb: animInfo('child', 'slash').dur }; const an = (e, f) => leiter.on?.(e, f); // Stimmung folgt dem Kampf
    an('los', () => { this.fest = 0; this.sieger = null; this.treffer = 0; for (const w of this.volk) w.freude = 0; }); an('stand', q => { if (q?.t === 0) { this.fest = 0; this.sieger = null; } }); an('ende', q => { this.fest = this.uhr; this.sieger = q?.sieger || 'x'; this.hund.bis = 0; });
    an('tot', q => { for (const w of this.volk) if (w.da && this.r.chance(0.6)) { if (w.fuer && w.fuer !== q.seite) w.freude = 0.9 + this.r.next(); else w.zuck = 1.2; } }); an('fertig', () => { if (this.r.chance(0.3)) this.meisterin.nick = 2.6; }); an('treffer', () => { if (this.lage === 'duell') this.raune(); }); an('abwehr', () => { if (this.lage === 'duell') this.raune(); });
  }
  raune() { for (const w of this.volk) if (w.da && this.r.chance(0.35)) w.zuck = max(w.zuck, 0.7 + 0.5 * this.r.next()); }
  hoehe(x, z) { return x > GANG.x0 - 0.3 && x < GANG.x1 + 0.3 && z > GANG.hinten && z < GANG.vorn + 0.52 ? this.platz.Y + GANG.boden : this.platz.boden(x, z); }

  // Wer steht wo? Bei jedem Wechsel der Art oder des Orts
  stelle(lage, sofort) {
    const alt = this.lage; this.lage = lage; const P = ORT[lage] || []; this.fest = 0; sofort ||= lage === 'mauer' || alt === 'mauer' || !alt; const tuer = x => (abs(x - GANG.tueren[0]) < abs(x - GANG.tueren[1]) ? GANG.tueren[0] : GANG.tueren[1]);
    this.volk.forEach((w, i) => {
      const p = P[i], wegx = x => (x > 53 ? [[57.9, 38.2], [55.5, 34.5]] : x < 28 ? [[26.0, 39.4], [25.9, 36.2]] : [[x, FLUR], [tuer(x), FLUR], [tuer(x), GANG.hinten + 0.32]]); w.freude = w.zuck = 0;
      if (p) { const her = wegx(p[0]).reverse(); if (sofort) { w.x = p[0]; w.z = p[1]; w.weg = []; w.warte = 0; } else if (!w.da) { w.x = her[0][0]; w.z = her[0][1]; w.warte = 0.15 * i + this.r.next() * 1.6; w.geh(...her.slice(1), p); } else w.geh(...(w.x > 28 && w.x < 53 && p[0] > 28 && p[0] < 53 ? [[w.x, FLUR], [p[0], FLUR], p] : [p])); w.da = 1; w.geht = 0; w.soll = p; }
      else if (w.da) { if (sofort) w.da = 0; else { w.warte = this.r.next() * 1.4; w.geh(...wegx(w.x)); w.geht = 1; } }
    });
    const [a, b] = this.lehr, m = this.magd, zu = lage === 'boden' || lage === 'duell'; for (const [w, i] of [[a, 0], [b, 1]]) { const q = zu ? [[57.75, 38.4], [57.75, 39.9 + i * 0.75]] : [[57.75, 38.4], [i ? 55.45 : 54.55, i ? 36.75 : 36.55]]; if (sofort) { [w.x, w.z] = q[1]; w.weg = []; } else w.geh(...(w.z < 38.4 === !zu ? [q[1]] : q)); } this.lt = 0; // Lehrlinge: zuschauen statt ueben
    if (sofort) { m.weg = []; if (m.z < 38.5) { m.x = 33.6; m.z = 38.82; } }
  }

  frame(dt, R) {
    const jetzt = performance.now(), fort = jetzt - this.sah > 700; this.sah = jetzt; this.uhr += dt; const lage = R.art === 'kampf' ? (R.auf?.ort === 'mauer' ? 'mauer' : 'boden') : R.art === 'duell' ? 'duell' : 'uebung'; if (lage !== this.lage) this.stelle(lage, fort);
    const M = this.mitte(R, lage), z = R.lage ? (R.lage.a?.treffer || 0) + (R.lage.b?.treffer || 0) : 0; if (z > this.treffer && this.r.chance(0.5)) this.raune(); this.treffer = z; this.team = teamRGB(R.world, 0); const rot = teamRGB(R.world, 1);
    for (const w of this.L) { w.zt += dt; if (w.zuck > 0) w.zuck = max(0, w.zuck - dt * 3.2); w.o.team = w.fuer === 'b' ? rot : this.team; }
    this.leute(dt, M); this.walpurgis(dt, M); this.lehrlinge(dt, M, lage); this.fegen(dt, M, lage); this.hof(dt, M);
    for (const w of this.L) w.yaw = dreh(w.yaw, w.blick, min(1, dt * 7));
  }
  mitte(R, lage) { const m = this._m ||= { x: 42, z: 45 }; if (lage === 'uebung' || lage === 'duell') { const i = R.ich; m.x = i.x; m.z = i.z; return m; } const g = R.gruppen; let x = 0, z = 0, n = 0; if (g) for (const s of ['a', 'b']) for (const u of g[s]) if (u.hp > 0) { const k = u.tg ? 3 : 1; x += u.x * k; z += u.z * k; n += k; } if (n) { m.x = x / n; m.z = z / n; } return m; }
  leute(dt, M) {
    const seit = this.uhr - this.fest; for (const w of this.volk) {
      if (!w.da) continue; if (w.warte > 0) { w.warte -= dt; if (!w.geht && w.weg.length > 1) continue; if (w.geht) { w.tu('idle'); continue; } } if (w.weg.length) { if (!w.lauf(dt) && w.geht) { w.da = 0; continue; } if (w.weg.length) continue; }
      w.blick = w.soll?.[2] ?? atan2(M.x - w.x, M.z - w.z) + 0.25 * sin(this.uhr * 0.21 + w.eig * 40); if (w.freude > 0) { w.freude -= dt; w.tu('cheer'); continue; }
      if (this.fest) { const mag = w.fuer === this.sieger || (!w.fuer && this.sieger !== 'x'), ab = 0.15 + w.eig * 0.9; w.tu(mag && seit > ab && seit < ab + 4.5 + w.eig * 4 ? 'cheer' : seit > ab + 1 && (w.eig * 7 + seit * 0.16) % 1 < 0.45 ? 'talk' : 'idle'); continue; }
      const q = (this.uhr * 0.045 + w.eig * 3.7) % 1; w.tu(q < 0.16 ? 'talk' : 'idle'); if (q < 0.16) w.blick += w.eig < 0.5 ? 0.8 : -0.8;
    }
  }
  walpurgis(dt, M) { const w = this.meisterin; if (w.nick > 0) w.nick -= dt; w.schau(M.x, M.z); w.tu(w.nick > 0 || (this.fest && this.uhr - this.fest > 1.6 && this.uhr - this.fest < 6) ? 'talk' : 'idle'); }
  // Zwei Lehrlinge mit Holzknueppeln: abwechselnd zwei Hiebe, dann verschnaufen
  lehrlinge(dt, M, lage) {
    const [a, b] = this.lehr; let geht = 0; for (const w of [a, b]) if (w.weg.length && (w.lauf(dt) || w.weg.length)) geht = 1; if (geht) return; if (lage === 'boden' || lage === 'duell') { for (const w of [a, b]) { w.schau(M.x, M.z); const s = this.uhr - this.fest; w.tu(this.fest && s > 0.3 && s < 6 ? 'cheer' : 'idle'); } return; }
    const T = this.lt = (this.lt + dt) % 15.5, d = this.dauer.hieb, H = [[0.4, a, b], [1.7, a, b], [3.5, b, a], [4.7, b, a], [6.6, a, b], [7.9, b, a], [8.95, a, b]]; let tat = null; for (const h of H) if (T >= h[0] && T < h[0] + d) tat = h; a.schau(b.x, b.z); b.schau(a.x, a.z);
    if (tat) { const [t0, x, y] = tat; if (x.hieb !== t0) { x.hieb = t0; x.anim = 'slash'; } x.zt = T - t0; y.tu('block'); y.hieb = -1; } else { a.hieb = b.hieb = -1; const s = T > 10.4 ? 'talk' : 'block'; a.tu(s === 'talk' && T > 12.8 ? 'idle' : s); b.tu(s === 'talk' && T < 12.6 ? 'idle' : s); } const k = 0.03 * sin(this.uhr * 1.3); a.x = 54.55 + k; b.x = 55.45 + k;
  }
  fegen(dt, M, lage) { const w = this.magd; if (lage === 'boden' || lage === 'duell') { const s = this.uhr - this.fest; w.schau(M.x, M.z); w.tu(this.fest && s > 0.6 && s < 5 ? 'cheer' : 'idle'); return; } w.x += w.r * 0.11 * dt; if (w.x > 34.6) w.r = -1; if (w.x < 32.4) w.r = 1; w.blick = w.r > 0 ? 1.25 : -1.25; w.tu('sweep'); }
  hof(dt, M) {
    const h = this.hund; if (h.weg.length) { h.lauf(dt); if (!h.weg.length) { h.ruht = !h.ruht && h.x > 50; h.bis = this.uhr + (h.ruht ? 26 + this.r.next() * 30 : 5); } } else { const jubel = this.fest && this.uhr - this.fest < 5; if (jubel) { h.schau(M.x, M.z); h.tu('talk'); h.bis = this.uhr + 3; h.ruht = false; } else if (h.ruht) h.tu('sleep'); else { h.tu(h.x > 52 ? 'eat' : 'idle'); h.schau(M.x, M.z); } if (this.uhr > h.bis) h.x > 52 ? h.geh([50.25, 38.80]) : h.geh([52.9, 38.6], [53.4, 36.9]); }
    for (const w of this.huhn) { if (w.weg.length) { w.lauf(dt); continue; } if (this.uhr < w.bis) continue; if (this.r.chance(0.45)) { const [a, b, c, d] = w.feld; w.geh([this.r.range(a, c), this.r.range(b, d)]); } else w.tu(this.r.chance(0.75) ? 'eat' : 'idle'); w.bis = this.uhr + 1.5 + this.r.next() * 4; }
  }
  liste() {
    const A = this.aus; A.length = 0; for (const w of this.L) { if (!w.da || (w.warte > 0 && !w.geht && w.weg.length > 1)) continue; const z = w.zeile, k = w.zuck > 0 ? 0.07 * sin(min(1, w.zuck) * PI) : 0; z[1] = w.x - sin(w.yaw) * k; z[2] = this.hoehe(w.x, w.z) - k * 0.25; z[3] = w.z - cos(w.yaw) * k; z[4] = w.yaw + k * 1.6; z[5] = ANIM[w.anim] ?? 0; z[6] = max(0, w.zt); A.push(z); } return A;
  }
}
