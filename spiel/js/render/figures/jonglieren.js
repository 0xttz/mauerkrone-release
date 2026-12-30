// Kaskade mit drei Bällen. Ein Schlag dauert 0,32 s. Links und rechts
// werfen abwechselnd innen ab und fangen außen. Jede Farbe kommt nach
// drei Schlägen in der anderen Hand wieder zum Abwurf.
import { B, J, LEN } from './gelenke.js';
import { greife, ort, setze } from './handziel.js';
import { pose } from './rig.js';
import { becken, knoechel } from './bewegung.js';

const { max, min, sin, cos, PI, floor } = Math;
const weich = t => { t = min(1, max(0, t)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const VOR = 2.5, FLUG = 2.25, SCHLAEGE = 18, TAKTE = 3.2;
export const DAUER = SCHLAEGE * TAKTE / 10;

// Der Anfang holt die Bälle vom Gürtel, der Schluss fängt alle drei.
// Nur den Mittelteil verlängern. Bei Schlag 3 und 9 stimmen Hände,
// Bälle (auch ihre Farben), Blick und Körperhaltung exakt überein.
function wurfzeit(w, u, m, T, rest) {
  const bis = w.t + rest + 1;
  if (m.wurf?.bis !== bis) {
    // Bei zwei Auftritten direkt nacheinander bleibt u.at gleich.
    const von = m.wurf?.at === u.at ? w.t : u.at;
    const ende = u.u === 'gast' && w.pl[u.pl]?.auflauf?.bis || Infinity;
    m.wurf = { at: u.at, von, bis, ende: min(bis, ende) };
  }
  const q = m.wurf;
  if (!q || q.at !== m.anT || T >= q.ende || q.ende - q.von < 32) return 0;
  const n = q.ende - q.von;
  const extra = 6 * Math.round((n / TAKTE - SCHLAEGE) / 6);
  const t = max(0, T - q.von) / n * (SCHLAEGE + extra) - VOR;
  const schlag = t < 3 ? t : t < 3 + extra ? 3 + (t - 3) % 6 : t - extra;
  return (schlag + VOR) / SCHLAEGE;
}

const BAELLE = ['balls'], FANGDAUER = 12;
const abwurf = (t, j) => j + 3 * max(0, min(3, floor((t - j) / 3)));
export function auftritt(w, u, m, o, T, rest) {
  const spielt = m.an === 'juggle';
  if (spielt && rest > 0) {
    o.wurfzeit = wurfzeit(w, u, m, T, rest); o.wz = BAELLE;
    m.wurf.phase = o.wurfzeit; m.wurf.zuletzt = T;
    return;
  }
  const q = m.wurf;
  if (spielt) { o.wurfzeit = 0; o.wz = BAELLE; }
  // Nach dem letzten Fang bleibt der Gast noch vor dem Publikum stehen,
  // bis er an der Reihe ist, den Platz zu verlassen. Einmal verneigen.
  if (spielt && u.u === 'gast' && u.leave && (!q || q.ende <= w.t) && !q?.fang) {
    if (!m.dank && u.wait - T >= 16) m.dank = { ab: T, dauer: min(22, u.wait - T) };
    if (m.dank) {
      o.verbeugt = min(1, (T - m.dank.ab) / m.dank.dauer);
      o.wz = null; o.fest = 1;
    }
  }
  if (!q) return;
  if (!q.fang && q.ende - w.t > 1 && T - q.zuletzt <= 1.5) q.fang = schluss(q.phase);
  if (!q.fang || T - q.zuletzt >= FANGDAUER || u.carry) {
    if (q.fang) o.fest = 1;
    if (!spielt || q.fang) delete m.wurf;
    return;
  }
  o.wz = BAELLE;
  o.wurfzeit = q.phase;
  o.wurfende = { id: o.id, baelle: q.fang, t: T - q.zuletzt };
}

// Bei einem plötzlichen Ruf zur Pause fliegen nur die schon geworfenen
// Bälle weiter. Die Hände gehören dann bereits zum Anlaufen oder Wenden.
function schluss(phase) {
  const p = pose(), t = phase * SCHLAEGE - VOR;
  jonglieren(p, phase);
  const baelle = [p.x1, p.x2, p.x3].map(({ at, s = 1 }, j) => {
    const i = abwurf(t, j), v = (t - i) / FLUG, links = (i % 2 === 0) === (v < 0);
    const rest = v < 0 ? 0 : max(0, 1 - v);
    return { at, s, h: links ? B.HAL : B.HAR, rest, b: B.X1 + j };
  });
  baelle.sort((a, b) => a.rest - b.rest);
  return baelle;
}

export function auffangen(P, { t, baelle }) {
  // Beim Abgehen zuerst die Hände vor dem Körper lassen, dann mit
  // den Bällen zum Gürtel führen. Die Beine dürfen bereits weitergehen.
  const ab = weich((t - 7) / 3), frei = weich((t - 9.5) / (FANGDAUER - 9.5));
  for (const [h, seite] of [[B.HAL, 1], [B.HAR, -1]]) {
    const ziel = [seite * mix(0.167, 0.114, ab), mix(HAND, 0.487, ab), mix(Z, 0.079, ab)];
    greife(P, seite > 0, ziel, weich(t / 1.7) * (1 - frei));
    const hand = ort(P, h, [J[h][0], J[h][1] - LEN.FAUST, 0]);
    const L = baelle.filter(b => b.h === h);
    L.forEach(({ b, at, s, rest }, i) => {
      const d = rest * FLUG * TAKTE, u = d ? min(1, t / d) : weich(t / 1.3);
      const quer = L.length === 2 ? (i ? -0.032 : 0.032) * weich(t / 1.3) : 0;
      const radius = s * (1 - weich((t - 8.5) / 1.5));
      const y = mix(at[1], hand[1] + PALME, u) + 4 * 0.407 * rest * rest * u * (1 - u);
      setze(P, b, [radius, 0, 0, 0, radius, 0, 0, 0, radius], [mix(at[0], hand[0], u), y, mix(at[2], hand[2] + quer, u)]);
    });
  }
}

const INNEN = 0.076, AUSSEN = 0.181, HAND = 0.595, PALME = 0.034, Z = 0.222;
function hand(t, s) {
  const start = s > 0 ? 0 : 1, ende = s > 0 ? 11 + FLUG : 10 + FLUG;
  const u = (min(ende, max(start - 0.75, t)) - start + 2) % 2;
  const fangen = u >= FLUG - 1;
  const v = fangen ? (u - (FLUG - 1)) / (3 - FLUG) : u / (FLUG - 1);
  const x = mix(INNEN, AUSSEN, weich(fangen ? 1 - v : v));
  const y = HAND + (fangen ? -0.25 : 0.29) * v * (1 - v);
  const an = weich((t + 1.65) / (start + 0.9)), ab = weich((t - ende) / (15.05 - ende));
  const k = an * (1 - ab);
  return [s * mix(0.114, x, k), mix(0.487, y, k), mix(0.079, Z, k), 1];
}

export function jonglieren(p, u) {
  const t = u * SCHLAEGE - VOR, a = PI * t;
  const wach = weich((t + 1.6) / 1.6) * (1 - weich((t - 12) / 2.9));
  p.fL = knoechel(0.078, 0.035, 0.21); p.fR = knoechel(-0.078, -0.035, -0.26);
  p.pel = [0.010 * sin(a) * wach, -0.016 - 0.007 * cos(2 * a) * wach, 0];
  p.tor = [0.04 - 0.064 * wach, 0.052 * sin(a) * wach, 0.012 * cos(a) * wach];
  p.head = [0.27 - 0.49 * wach, -0.11 * sin(a) * wach, 0];
  p.hL = hand(t, 1); p.hR = hand(t, -1);
  p.eL = [0.72, -1, -0.3]; p.eR = [-0.72, -1, -0.3];
  becken(p, p.pel[1], 0.995, 0.002);
  const ball = j => {
    const i = abwurf(t, j), s = i % 2 ? -1 : 1;
    const v = (t - i) / FLUG;
    if (v >= 0 && v < 1) {
      const x = s * mix(INNEN, -AUSSEN, v), y = HAND + PALME + 4 * 0.407 * v * (1 - v);
      return { at: [x, y, Z, 1], m: 1 };
    }
    const [x, y, z] = (v < 0 ? s : -s) > 0 ? p.hL : p.hR;
    // Vor dem ersten Wurf und nach dem letzten Fang liegen zwei
    // nebeneinander in der Linken. Erst am Gürtel verschwinden sie.
    const extra = j === 2 ? 1 - weich(t / 0.9) : j === 0 ? weich((t - 11.25) / 1.2) : 0;
    const sichtbar = weich((z - 0.079) / 0.047);
    return { at: [x - 0.060 * extra, y + PALME - 0.015 * extra, z + 0.025 * extra, 1], m: 1, s: sichtbar };
  };
  p.x1 = ball(0); p.x2 = ball(1); p.x3 = ball(2);
  // Die Handfläche liegt mittig unter beiden Bällen.
  const paar = 1 - weich(t / 0.9) + weich((t - 11.25) / 1.2);
  p.hL[0] -= 0.030 * paar; p.hL[2] += 0.0125 * paar;
}
