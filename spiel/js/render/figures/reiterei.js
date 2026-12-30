// Leben der Reiter im Bild: Gangart nach dem wirklichen Tempo (Schritt, Trab, Galopp), eigene Gesten von Mann und Pferd im Stand, Satz in den ersten Stoss nach dem Anritt, steigende Pferde bei schweren Treffern, Sturz nach beiden Seiten.
// Haengt an wenigen Zeilen in figures.js. Reine Rechnung ohne three.js. Die Rechnung des Spiels bleibt unberuehrt: Hier wird nur ausgesucht, welche gebackene Bewegung sie zeigt.
//   reiterei(kinds, bank, human)       einmal beim Backen: neue Bewegungen und ihre Eintraege
//   new Reiterei(view)                 je Ansicht: Gedaechtnis je Reiter (Tempo, Gangart, letzte Bewegung)
// Reiter und Pferd zeigen immer dasselbe Einzelbild. e.pferd = Eintrag des Pferdes zu einem Reitereintrag, sonst gilt der gleichen Namens. e.gesten = Fassungen einer Schleife als Zeilenversatz { mann, pferd }:
// Alle beginnen in derselben Haltung und teilen den Ruecken des Pferdes, deshalb darf bei jedem Umlauf eine andere folgen, ohne dass etwas springt.
import { ANIMS, ANIM } from '../../data/kinds.js';
import { CLIPS, RIDE } from './clips.js';
import { BEASTS } from './beasts.js';
import { K, S, C } from './rig.js';
import { kampfross } from './fauna.js';
import { RUECKEN, STAND, FOLGE, GANG } from './pferd.js';
import { rosswert, wuchs } from './ross-eigen.js';

const { sin, max, min, PI, exp, floor } = Math, D = BEASTS.destrier;
const huegel = (u, a, b, c, d) => K(u, 0, 0, a, 0, b, 1, c, 1, d, 0, 1, 0), stoss = (u, a, b) => u <= a || u >= b ? 0 : sin(PI * (u - a) / (b - a));

// ---------- Pferd im Stand: gemeinsamer Ruecken (RUECKEN.idle), darueber je Fassung Hals, Kopf, Schweif und Hufe ----------
function ruht(p, u) {
  const b = S(u * 2), r = 0.5 + 0.5 * C(u), q = RUECKEN.idle(u), [, , , hr] = STAND; p.x = q.x; p.y = q.y; p.z = q.z; p.rot = q.rot; p.neck = [0.10 + 0.02 * b, 0, 0]; p.head = [0.10 + 0.03 * b, 0, 0]; p.tail = [0.03, 0.10 * S(u * 2), 0.05 * b];
  p.legs[3] = [hr[0], 0.021 * r, hr[2] + 0.028 * r, 0.62 * r, 0, 0, 0.15 * r]; p.legs[0][2] += 0.020; p.legs[1][2] -= 0.012;
}
const RUHE = [
  // ruhig, schaut ein wenig umher
  (p, u) => { p.neck[1] = 0.22 * K(u, 0, 0, 0.20, 0, 0.34, 1, 0.52, 1, 0.66, -0.5, 0.84, -0.5, 1, 0); p.head[1] = 0.4 * p.neck[1]; },
  // scharrt dreimal mit dem linken Vorderhuf, der Kopf nickt mit
  (p, u) => { const w = huegel(u, 0.12, 0.20, 0.68, 0.82), k = u < 0.18 || u > 0.72 ? 0 : (u - 0.18) / 0.18 % 1, vor = k < 0.45 ? K(k, 0, -0.05, 0.45, 0.115) : K(k, 0.45, 0.115, 1, -0.05), f = p.legs[0]; f[1] += w * (k < 0.45 ? 0.085 * sin(PI * k / 0.45) : 0.004); f[2] += w * vor; f[4] = 0.35 * w * (k < 0.45 ? sin(PI * k / 0.45) : 0); p.neck[0] += w * (0.20 + 0.07 * sin(PI * 2 * k)); p.neck[1] = 0.16 * w; p.head[0] += 0.12 * w; },
  // wirft zweimal den Kopf hoch
  (p, u) => { const a = stoss(u, 0.22, 0.38) + 0.8 * stoss(u, 0.40, 0.56), n = stoss(u, 0.34, 0.44) + stoss(u, 0.52, 0.64); p.neck[0] += -0.34 * a + 0.16 * n; p.head[0] += -0.20 * a + 0.24 * n; p.head[2] = 0.10 * a; p.tail[1] += 0.3 * a; },
  // schlaegt nach Fliegen: Schweif links und rechts, der linke Hinterhuf stampft, der Kopf fragt zur Flanke
  (p, u) => { const w = huegel(u, 0.10, 0.18, 0.66, 0.80); p.tail = [0.12 * w + 0.03, 1.05 * w * S(u * 5), 0.10 * w * S(u * 5 - 0.2)]; p.legs[2][1] += 0.075 * stoss(u, 0.36, 0.47); p.legs[2][2] += 0.045 * stoss(u, 0.34, 0.49); p.neck[1] = -0.62 * huegel(u, 0.22, 0.36, 0.54, 0.70); p.neck[0] += 0.12 * Math.abs(p.neck[1]); p.head[1] = 0.45 * p.neck[1]; },
  // laesst den Hals haengen und doest
  (p, u) => { const w = huegel(u, 0.06, 0.30, 0.74, 0.94); p.neck[0] += 0.62 * w + 0.03 * w * S(u * 4); p.head[0] += 0.06 * w; p.tail[1] += 0.25 * w * S(u * 3); },
  // steht auf: Hals hoch, schaut weit hinaus
  (p, u) => { const w = huegel(u, 0.08, 0.18, 0.78, 0.92); p.neck[0] -= 0.26 * w; p.head[0] += 0.12 * w; p.neck[1] = w * 0.55 * K(u, 0, -0.6, 0.30, -0.8, 0.46, 1, 0.70, 1, 0.9, 0, 1, 0); p.head[1] = 0.5 * p.neck[1]; },
  // tritt vorn um, der Schweif wischt einmal
  (p, u) => { const f = p.legs[1]; f[1] += 0.060 * stoss(u, 0.16, 0.27) + 0.055 * stoss(u, 0.66, 0.77); f[2] += 0.085 * K(u, 0, 0, 0.17, 0, 0.26, 1, 0.67, 1, 0.76, 0, 1, 0); p.neck[1] = -0.20 * huegel(u, 0.14, 0.30, 0.60, 0.80); p.tail[1] += 0.8 * stoss(u, 0.40, 0.52) - 0.6 * stoss(u, 0.52, 0.64); },
];
const WAHL_PFERD = [0, 1, 0, 3, 2, 4, 6, 3, 5, 1, 6];

// ---------- Mann im Stand: Zusatz auf die Ruhehaltung seiner Schule ----------
const HALTUNG = [
  null,
  (p, u) => { const w = huegel(u, 0.08, 0.20, 0.44, 0.58), v = huegel(u, 0.56, 0.66, 0.80, 0.94); p.head[1] += 0.85 * w - 0.60 * v; p.tor[1] += 0.26 * w - 0.16 * v; },                                       // schaut nach links und rechts zu den anderen
  (p, u) => { const w = huegel(u, 0.12, 0.24, 0.60, 0.78), j = stoss(u, 0.30, 0.42); p.hR = p.hR.slice(); p.hR[1] += 0.050 * w + 0.022 * j; p.hR[2] += 0.020 * w; p.tr = { ...p.tr, r: [p.tr.r[0] + 0.24 * w, p.tr.r[1] || 0, (p.tr.r[2] || 0) - 0.12 * w] }; p.head[0] -= 0.14 * w; p.head[1] -= 0.45 * w; p.tor[1] -= 0.10 * w; }, // fasst die Lanze nach und schaut zur Spitze
  (p, u) => { const w = huegel(u, 0.10, 0.26, 0.62, 0.84); p.tor[0] += 0.34 * w; p.head[0] += 0.20 * w; p.tor[2] = (p.tor[2] || 0) + 0.07 * w * S(u * 2); },                                                      // beugt sich zum Pferdehals
  (p, u) => { const w = huegel(u, 0.16, 0.28, 0.50, 0.66); p.pel = p.pel.slice(); p.pel[1] += 0.030 * w; p.tor[0] -= 0.16 * w; p.head[0] -= 0.06 * w; p.head[1] += 0.30 * w * S(u * 2); },                        // stellt sich in die Buegel und haelt Ausschau
];
const WAHL_MANN = [0, 1, 2, 0, 3, 1, 4, 2];

// ---------- Backen ----------
const REITER_CLIPS = {
  knight: [['idleKn', 'stepKn', 'zRitter'], ['oLanzenstoss', 'vLanzenstoss', 'zLanzenstoss'], ['oReiterschwert', 'vReiterschwert', 'zReiterschwert']],
  lightcav: [['idleKn', 'stepKn', 'zRitter']],
};
export function reiterei(kinds, bank, human) {
  const R = kinds.destrier; if (!R) return;
  const ross = (c, f) => { const loop = !c.once; return { ...R.A[ANIM.idle], n: c.n, loop, dur: c.dur, rate: 1 / c.dur, gait: c.gait || 0, hit: c.hit, row: bank.bake(c.n, loop, (u, out, off) => { const p = D.leer(D); f(p, u); D.loese(D, p, out, off); }) }; };
  const pferdIdle = R.A[ANIM.idle], fassung = RUHE.map(f => ross({ n: RIDE.idle.n, dur: RIDE.idle.dur }, (p, u) => { ruht(p, u); f(p, u); }).row);
  const g = GANG.walk({ ...D, spin: 0 }), schritt = ross({ n: g.n, gait: FOLGE.walk.gait, dur: FOLGE.walk.gait / 1.2 }, (p, u) => g.f(p, u));
  const steigt = ross({ n: RIDE.hit.n, dur: 1.05, hit: 0.3, once: 1 }, (p, u) => kampfross('steigt')(D).f(p, u));
  const faellt = GANG.fall(D), links = f => (p, u) => { f(p, u); spiegle(p); }, sturz = ross({ ...faellt, n: R.A[ANIM.fall].n, dur: R.A[ANIM.fall].dur, once: 1 }, links((p, u) => faellt.f(p, u))), tot = ross({ n: 2, dur: 1, once: 1 }, links((p, u) => faellt.f(p, 1)));
  for (const kindId in kinds) {
    const k = kinds[kindId]; if (!k?.def?.ride || !k.more?.includes('destrier')) continue;
    const saetze = REITER_CLIPS[kindId] || [['idleKn', 'stepKn', 'zRitter']];
    k.S.forEach((T, sty) => {
      const [id, schrittId, steigtId] = saetze[sty] || saetze[0], idle = T[ANIM.idle]; if (!id) return;
      const mann = HALTUNG.map((f, i) => { if (!f) return idle.row; const q = `${id}~${i}`, c = CLIPS[id]; CLIPS[q] ||= { ...c, id: q, f: (p, u) => { c.f(p, u); for (const k2 of ['tor', 'head']) p[k2] = p[k2].slice(); f(p, u); } }; return human(q).row; });
      T[ANIM.idle] = { ...idle, streu: 0.20, pferd: { ...pferdIdle, row: fassung[0] }, gesten: { mann, pferd: fassung } };
      const s = human(schrittId); T.schritt = { ...T[ANIM.walk], row: s.row, n: s.n, gait: s.gait, dur: s.gait / 1.2, rate: 1.2 / s.gait, pferd: schritt };
      const z = human(steigtId); T.steigt = { ...T[ANIM.flinch], row: z.row, n: z.n, dur: z.dur, rate: 1 / z.dur, hit: z.hit, pferd: steigt };
      for (const a of ANIMS) if (a.startsWith('fall')) (T.stuerzt ||= [])[ANIM[a]] = { ...T[ANIM[a]], pferd: sturz };
      T.liegt = { ...T[ANIM.dead], pferd: tot };
    });
  }
}
// Haltung des Pferdes an der Mitte spiegeln
function spiegle(p) {
  p.x = -p.x; p.rot = [p.rot[0], -p.rot[1], -p.rot[2]]; for (const k of ['neck', 'head']) p[k] = [p[k][0], -p[k][1], -p[k][2]]; p.tail = [p.tail[0], -p.tail[1], p.tail[2]];
  const f = q => { q = q.slice(); q[0] = -q[0]; if (q[7]) q[7] = -q[7]; return q; }, [a, b, c, d] = p.legs, w = v => v && [-v[0], v[1], v[2]], [e, g, h, i] = p.pole; p.legs = [f(b), f(a), f(d), f(c)]; p.pole = [w(g), w(e), w(i), w(h)];
}

// ---------- Je Bild ----------
const REITET = new Set(['walk', 'run', 'carry', 'ride'].map(a => ANIM[a])), ANRITT = new Set([ANIM.charge, ANIM.gallop]), HIEBT = new Set(['slash', 'slash2', 'slash3', 'smash', 'stab', 'hew', 'hew2'].map(a => ANIM[a]).filter(a => a !== undefined)), ZUCKT = new Set(['flinch', 'flinchL', 'flinchR'].map(a => ANIM[a])), FAELLT = new Set(ANIMS.filter(a => a.startsWith('fall')).map(a => ANIM[a]));
// Gangart nach Tempo (Kacheln je Sekunde bei Groesse 1): aufwaerts und abwaerts mit Spielraum, damit kein Pferd zwischen zwei Gaengen flackert. MIN = so lange bleibt es mindestens dabei
const AUF = [1.55, 2.70], AB = [1.20, 2.30], MIN = 0.45;
const wirr = (s, k) => { const x = sin(s * 912.7 + k * 78.233) * 43758.5453; return x - floor(x); };
export const linksum = seed => wirr(seed, 5) < 0.5; // dieses Pferd stuerzt auf die linke Seite

export class Reiterei {
  constructor(n = 256) { this.n = 0; this.wachse(n); }
  wachse(n) { const o = this, g = (T, k) => { const a = new T(n); if (o[k]) a.set(o[k]); return a; }; this.v = g(Float32Array, 'v'); this.fahrt = g(Float32Array, 'fahrt'); this.gang = g(Int8Array, 'gang'); this.seit = g(Float32Array, 'seit'); this.anim = g(Int16Array, 'anim'); this.t = g(Float64Array, 't'); this.zahl = g(Uint16Array, 'zahl'); this.art = g(Uint8Array, 'art'); this.da = g(Int32Array, 'da'); this.n = n; }
  // Eintrag fuer diesen Reiter in diesem Bild. T = Bewegungstafel seiner Schule, e = was die Rechnung meldet
  waehle(view, T, e, anim, t, id, x, z, groesse, seed) {
    if (FAELLT.has(anim)) return linksum(seed) && T.stuerzt ? T.stuerzt[anim] : e; if (anim === ANIM.dead) return linksum(seed) && T.liegt ? T.liegt : e;
    const s = id === undefined ? undefined : view.slot.get(id); if (s === undefined) return REITET.has(anim) ? T[ANIM.walk] : e; if (s >= this.n) this.wachse(max(s + 1, this.n * 2));
    const q = view.mem, dt = view.takt, dx = x - q.x[s], dz = z - q.z[s], w = Math.sqrt(dx * dx + dz * dz), neu = this.da[s] < view.tick - 1 || this.da[s] > view.tick; this.da[s] = view.tick;
    if (neu) { this.v[s] = -1; this.fahrt[s] = 0; this.gang[s] = -1; this.seit[s] = 9; this.anim[s] = -1; this.t[s] = 0; this.art[s] = 0; }
    else if (dt > 0 && w < 1.5) { const v = w / dt / groesse; this.v[s] = this.v[s] < 0 ? v : this.v[s] + (v - this.v[s]) * (1 - exp(-dt / 0.20)); this.seit[s] += dt; } // eben erst im Bild: gleich das volle Tempo
    const v = this.v[s], war = this.anim[s], beginn = war !== anim || t < this.t[s] - 0.05; this.t[s] = t;
    if (beginn) { this.anim[s] = anim; this.zahl[s]++; const k = wirr(seed, this.zahl[s]); this.art[s] = HIEBT.has(anim) && (ANRITT.has(war) || v > 2.2) ? 1 : ZUCKT.has(anim) && T.steigt && k < 0.34 ? 2 : 0; }
    // so heftig schlagen Decke und Haar
    if (dt > 0) { const soll = this.art[s] ? 0.75 : HIEBT.has(anim) ? 0.45 : min(1, v / 3.6); this.fahrt[s] += (soll - this.fahrt[s]) * (1 - exp(-dt / (soll > this.fahrt[s] ? 0.15 : 0.45))); }
    if (this.art[s] === 1) return T[ANIM.feat] || e; if (this.art[s] === 2) return T.steigt; // Anprall: das Pferd springt in den ersten Stoss
    if (!REITET.has(anim)) { this.gang[s] = ANRITT.has(anim) ? 2 : -1; return e; }
    if (v < 0) return T[ANIM.walk]; let g = this.gang[s]; if (g < 0) { g = v > AUF[1] ? 2 : v > AUF[0] ? 1 : 0; this.seit[s] = 0; } else if (this.seit[s] > MIN) { const a = g; if (g < 2 && v > AUF[g]) g++; else if (g > 0 && v < AB[g - 1]) g--; if (g !== a) this.seit[s] = 0; } this.gang[s] = g;
    return g === 0 ? T.schritt || e : g === 1 ? T[ANIM.walk] : T[ANIM.ride];
  }
  // Nummer des Umlaufs einer Schleife → welche Geste Mann und Pferd zeigen, als Versatz der Zeilen gegen ihren Eintrag
  geste(e, seed, umlauf, pferd) { const L = pferd ? WAHL_PFERD : WAHL_MANN, i = L[(wirr(seed, umlauf * 2 + (pferd ? 1 : 0)) * L.length) | 0]; return pferd ? e.gesten.pferd[i] - e.pferd.row : e.gesten.mann[i] - e.row; }
  wert(zufall, s) { return rosswert(zufall, s >= 0 && s < this.n ? this.fahrt[s] : 0); }
}
export { wuchs };
