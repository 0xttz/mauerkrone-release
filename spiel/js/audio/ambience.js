// Umgebungsklang nach Reglern (birds, wind, water, crowd, night, rain, winter, battle, storm; je 0..1): nahtlose Stereoschleifen aus assets/klang/, ersatzweise errechnet vom Rechenknecht,
// dazu einzelne Rufe aus der Geräuschsammlung in zufälligem Abstand. Böen und Tropfen wandern, damit keine Schleife auffällt.
import { Bild, Zufall, TAU, kl, db, fertig, naht } from './dsp.js';
import { TER } from '../data/terrain.js';
const { sin, max, min, abs, exp, log } = Math;

// ---------- Schleifen (laufen im Worker) ----------
const boe = (T, L) => t => max(0.1, L.reduce((a, [n, g, p]) => a + g * sin(TAU * n * t / T + p), 0.55)); // Böen, die nach T Sekunden genau wieder beginnen
const zwei = (sr, T, seed, laut, fn, o = {}) => { const X = 0.7, K = [0, 1].map(c => { const B = new Bild(sr, T + X, new Zufall(seed + c * 977)); fn(B, T + X, c); return naht(B.d, sr, T); }); return { sr, K: fertig(K, sr, { laut, tief: 40, ab: 0, schleife: true, ...o }) }; };
const plopp = (B, t, f, g, T = 0.045) => B.ton(t, T * 1.3, { f: s => f * (1 + 5 * s), a: s => g * exp(-6.9 * s / T), an: 0.001, ab: 0.004 });
const PLAN = {
  wind: sr => zwei(min(sr, 22050), 12, 101, -30, (B, D, c) => { const g = boe(12, [[1, 0.2, c * 0.5], [3, 0.2, 1.3 + c * 0.7], [7, 0.12, 2.1], [13, 0.06, 4]]); B.rausch(0, D, { f: 170, q: 0.5, typ: 'lp', a: 1.6, form: u => g(u * D) }); B.rausch(0, D, { f: t => 330 + 330 * g(t), q: 0.8, a: 0.9, form: u => g(u * D) ** 1.6 }); B.rausch(0, D, { f: t => 560 + 380 * g(t) + 40 * sin(t * 2.2), q: 11, a: 0.5, form: u => max(0, g(u * D) - 0.45) ** 1.6 }); }),
  laub: sr => zwei(sr, 9, 131, -34, (B, D, c) => { const g = boe(9, [[1, 0.22, 0.4 + c], [2, 0.2, 2.2], [5, 0.16, 1 + c * 0.6], [11, 0.1, 3]]); B.rausch(0, D, { f: t => 2600 + 1500 * g(t), q: 0.6, a: 0.7, form: u => g(u * D) ** 2 }); B.rausch(0, D, { f: 6500, q: 0.7, a: 0.35, form: u => g(u * D) ** 2.6 }); const R = B.R; for (let i = 0; i < D * 34; i++) { const t = R.n() * D; B.rausch(t, 0.012, { f: R.r(1800, 6000), q: 1.2, a: 0.9 * g(t) ** 2 * R.n() ** 2, T: 0.012 }); } }),
  bach: sr => zwei(sr, 10, 151, -30, (B, D, c) => { const R = B.R, g = boe(10, [[2, 0.08, c], [5, 0.08, 1], [9, 0.06, 2 + c]]); B.rausch(0, D, { f: 620, q: 0.5, a: 0.42, form: u => g(u * D) }); B.rausch(0, D, { f: 1900, q: 0.6, a: 0.3, form: u => g(u * D + 0.4) }); B.rausch(0, D, { f: 4600, q: 0.6, a: 0.1, form: () => 1 }); for (let i = 0; i < D * 46; i++) { const f = 300 * 6 ** R.n(); plopp(B, R.n() * D, f, 0.5 * R.n() ** 2.2 * (600 / f) ** 0.3, 24 / f + 0.012); } }),
  regen: sr => zwei(sr, 9, 171, -30, (B, D) => { const R = B.R; B.rausch(0, D, { f: 5200, q: 0.45, a: 0.5, form: u => 0.9 + 0.1 * sin(TAU * 3 * u * D / 9) }); B.rausch(0, D, { f: 1700, q: 0.5, a: 0.16, form: () => 1 }); const T = [0, 1, 2, 3, 4].map(i => { const S = B.neu(0.03); S.rausch(0, 0.012, { f: [1900, 2800, 3900, 5200, 7000][i], q: 1.6, a: 1, an: 0.0003, T: 0.008 }); return S; }); for (let i = 0; i < D * 190; i++) B.misch(R.p(T), R.n() * D, 1.5 * R.n() ** 3, R.r(0.8, 1.25)); for (let i = 0; i < D * 5; i++) plopp(B, R.n() * D, R.r(500, 1300), 0.3 * R.n(), 0.04); }),
  guss: sr => zwei(sr, 11, 191, -28, (B, D, c) => { const R = B.R, g = boe(11, [[1, 0.1, c], [3, 0.1, 1.7], [8, 0.06, 0.6 + c]]); B.rausch(0, D, { f: 900, q: 0.4, a: 0.8, form: u => g(u * D) + 0.3 }); B.rausch(0, D, { f: 3300, q: 0.4, a: 0.45, form: u => g(u * D) + 0.3 }); for (let i = 0; i < D * 26; i++) plopp(B, R.n() * D, R.r(260, 900), 0.8 * R.n() ** 2, 0.055); }),
  grillen: sr => { const T = 8; return zwei(sr, T, 211, -32, (B, D, c) => { const R = new Zufall(77); for (let k = 0; k < 7; k++) { const f = R.r(3900, 5000), n = 9 + R.i(8), p = R.n() * T, pan = k / 6, g = R.r(0.25, 1) * (c ? pan : 1 - pan) ** 0.5, puls = 2 + R.i(3), an = R.r(0.022, 0.03), pause = R.i(n), J = Array.from({ length: n }, () => R.w() * 0.02); for (let q = 0; q < n; q++) { if (q === pause || q === pause + 1) continue; for (let r = -1; r < 2; r++) for (let i = 0; i < puls; i++) { const t = p + (q / n + r) * T + J[q] + i * an; if (t < 0 || t > D - 0.03) continue; B.ton(t, 0.017, { f, a: s => g * sin(Math.PI * kl(s / 0.017)) * (0.6 + 0.4 * i / puls), an: 0.003, ab: 0.004 }); } } } B.rausch(0, D, { f: 230, q: 0.5, typ: 'lp', a: 0.05, form: () => 1 }); }, { tief: 100 }); },
  still: sr => zwei(min(sr, 22050), 13, 231, -31, (B, D, c) => { const g = boe(13, [[1, 0.24, c * 0.8], [2, 0.16, 2], [5, 0.1, 0.7]]); B.rausch(0, D, { f: 240, q: 0.6, typ: 'lp', a: 1.2, form: u => g(u * D) }); B.rausch(0, D, { f: t => 780 + 160 * g(t), q: 7, a: 0.12, form: u => g(u * D) ** 2 }); B.rausch(0, D, { f: 7000, q: 0.8, a: 0.02, form: () => 1 }); }),
};
export const SCHLEIFEN = Object.fromEntries(Object.entries(PLAN).map(([n, f]) => [n, sr => { const r = f(sr); r.K.sr = r.sr; return r.K; }]));
export const RATE = { wind: 22050, still: 22050 };

// ---------- Spielen ----------
// Manche Stereodateien enthalten eine Monospur und einen leeren Kanal. Einmal beim Laden prüfen.
// Die Leistung bleibt gleich: Der StereoPanner verteilt Mono selbst, sonst spielt es auf beiden Seiten.
function kanaele(ctx, b, mitPan) {
  if (b.numberOfChannels !== 2) return b;
  const l = b.getChannelData(0), r = b.getChannelData(1);
  let links = 0, rechts = 0;
  for (let i = 0; i < b.length; i++) { links += l[i] * l[i]; rechts += r[i] * r[i]; }
  if (min(links, rechts) >= 1e-6 * max(links, rechts)) return b; // unter 60 dB Unterschied echtes Stereo erhalten
  const mono = ctx.createBuffer(1, b.length, b.sampleRate), ziel = mono.getChannelData(0), quelle = links > rechts ? l : r;
  if (mitPan) ziel.set(quelle);
  else for (let i = 0; i < b.length; i++) ziel[i] = quelle[i] * Math.SQRT1_2;
  return mono;
}

// Derselbe Ausschnitt wie für die Regler in Klang.update. Ein Ufer oder eine Gruppe klingt breit.
// Geht der Blick mitten hindurch, gleichen sich die Seiten aus. Rechts im Bild ist (-cos(yaw), sin(yaw)).
function richtung(n, w, v) {
  const c = Math.cos(v.yaw), s = sin(v.yaw), R = n === 'bach' ? 4 + v.dist * 0.36 : max(14, v.dist * 0.55);
  let seite = 0, gewicht = 0;
  const dazu = (x, z, anteil = 1) => {
    const dx = (x - v.x) / R, dz = (z - v.z) / R, g = anteil * max(0, 1 - dx * dx - dz * dz);
    seite += (s * dz - c * dx) * g; gewicht += g;
  };
  if (n === 'bach') {
    // Symmetrische Stichprobe. Auch in der Übersicht höchstens 64 Kacheln lesen.
    for (let j = -3.5; j <= 3.5; j++) for (let i = -3.5; i <= 3.5; i++) {
      const x = v.x + i * R / 4, z = v.z + j * R / 4;
      if (x < 0 || z < 0 || x >= w.N || z >= w.N) continue;
      const k = w.map.ter[(z | 0) * w.N + (x | 0)];
      if (k === TER.DEEP || k === TER.SHALLOW) dazu(x, z);
    }
  } else {
    // Ein Händler, der gerade am Stand feilscht, prägt das Marktgeräusch stärker als einzelne Passanten.
    for (const u of w.near(v.x, v.z, R)) if (u.u === 'civ' && !u.inside) dazu(u.x, u.z, u.kind === 'trader' && u.anim === 'talk' ? 6 : 1);
  }
  return kl(0.8 * seite / max(1, gewicht), -0.5, 0.5);
}

// Lautheit der Schleifen aus den Reglern A; g(A) 0..1
const REGEL = {
  wind: A => 0.1 + 0.95 * A.wind ** 1.4, laub: A => A.wind ** 1.3 * (1 - A.winter) * (1 - 0.7 * A.rain) * 0.75, bach: A => A.water ** 0.8, regen: A => min(1, A.rain * 1.5) * (1 - 0.35 * A.rain), guss: A => kl((A.rain - 0.35) / 0.65) ** 1.3 * 1.1, grillen: A => A.night ** 1.2 * (1 - kl(A.rain * 3)) * (1 - A.winter) * 0.85, still: A => kl(0.8 * A.winter + 0.35 * A.night),
  // nur als Aufnahme vorhanden
  voegel: A => A.birds ** 1.3 * 0.9, nacht: A => A.night * (1 - A.rain) * 0.8, schlacht: A => A.battle ** 0.8, sturm: A => A.storm * 0.9,
};
const NUR = new Set(['voegel', 'nacht', 'schlacht', 'sturm']);
const DORF = ['chicken', 'hammer', 'pig', 'cart', 'trade'];
// Im Spiel kommen Hammer und Schweine schon vom Handgriff bzw. Stall. Für den Rest
// nur bei einem fälligen Ruf nachsehen, was in der Nähe tatsächlich zu hören ist.
function dorfRuf(g, zuletzt, zufall) {
  const { world: w, view: v } = g, R = kl(v.dist * 0.55, 14, 24), orte = new Map();
  const nahe = (id, x, z) => {
    const d = (x - v.x) ** 2 + (z - v.z) ** 2;
    if (d < (orte.get(id)?.d ?? R * R)) orte.set(id, { id, x, z, d });
  };
  for (const b of w.blds) if (b.t === 'market' && b.prog >= 1 && b.on !== 0 && b.busy && !b.burn) nahe('trade', b.cx, b.cz);
  for (const u of w.near(v.x, v.z, R)) if (u.kind === 'oxcart' && (u.anim === 'walk' || u.anim === 'carry')) nahe('cart', u.x, u.z);
  const tiere = g.stage.getier;
  if (tiere?.w === w && tiere.t >= 0) for (const h of tiere.hoefe) if (h.da) for (const t of h.tiere) {
    if (t.art === 'chicken' && t.f < 0.5 && !t.tot) nahe('chicken', t.x, t.z);
  }
  if (orte.size > 1) orte.delete(zuletzt);
  return [...orte.values()][zufall() * orte.size | 0];
}
// Einzelne Rufe: [Kennungen, mittlerer Abstand in s bei vollem Regler, Regler 0..1, Lautstärke, Ferne 0..1]
const RUFE = [
  [['bird_a', 'bird_c', 'bird_e', 'bird_b', 'bird_a'], 3.4, A => A.birds, 0.9, 0.35], [['bird_b', 'bird_c', 'bird_b'], 5.5, A => A.birds, 0.7, 0.6], [['bird_d'], 55, A => A.birds * (1 - A.crowd), 0.8, 0.9], [['crow'], 26, A => kl(A.winter * 0.9 + (1 - A.birds) * 0.25) * (1 - A.night) * (1 - A.rain), 0.6, 0.7], [['bird_b'], 24, A => A.winter * (1 - A.night), 0.5, 0.5],
  [['owl'], 48, A => A.night * (1 - A.rain), 0.75, 0.7], [['wolf'], 170, A => A.night * (0.3 + 0.7 * A.winter), 0.4, 1], [['dog'], 75, A => kl(A.night * 0.8 + A.crowd * 0.5), 0.35, 0.8], [['laugh', 'cough', 'laugh', 'lute_riff'], 14, A => A.crowd ** 1.5, 0.35, 0.4], [DORF, 9, A => A.crowd, 0.32, 0.5],
];
export class Umgebung {
  // ruf(id, { vol, pan, fern } oder { vol, x, z }): Geräusch auf dem Umgebungsbus. holen(id): fertige Puffer aus der Geräuschsammlung
  constructor(ctx, ziel, bank, { ruf = null, holen = null, aufnahme = null, zufall = Math.random } = {}) { this.ctx = ctx; this.ziel = ziel; this.bank = bank; this.ruf = ruf; this.holen = holen; this.aufnahme = aufnahme; this.zufall = zufall; this.A = { birds: 0, wind: 0, water: 0, crowd: 0, night: 0, rain: 0, winter: 0, battle: 0, storm: 0 }; this.S = {}; this.uhr = RUFE.map(r => r[1] * (0.3 + zufall())); this.p = [zufall() * 9, zufall() * 9]; this.t = 0; }
  regler(A) { for (const k in this.A) if (A[k] !== undefined) this.A[k] = kl(+A[k] || 0); }
  _start(n) {
    const s = (this.S[n] = { g: this.ctx.createGain(), ist: 0 }), { ctx } = this; s.g.gain.value = 0; s.f = ctx.createBiquadFilter(); s.f.type = 'lowpass'; s.f.frequency.value = 15000;
    if ((n === 'bach' || n === 'markt') && ctx.createStereoPanner) { s.p = ctx.createStereoPanner(); s.f.connect(s.p); s.p.connect(s.g); }
    else s.f.connect(s.g);
    s.g.connect(this.ziel);
    const los = (b, rate = 1, pan = 0) => { const q = ctx.createBufferSource(); q.buffer = b; q.loop = true; q.playbackRate.value = rate; let z = q; if (pan && ctx.createStereoPanner) { z = ctx.createStereoPanner(); z.pan.value = pan; q.connect(z); } z.connect(s.f); q.start(0, this.zufall() * b.duration); };
    const echt = this.aufnahme ? this.aufnahme(n) : Promise.resolve(null); echt.then(b => { if (b) { s.echt = true; if (n === 'voegel') this.chor = 1; los(kanaele(ctx, b, s.p), 0.985 + 0.03 * this.zufall()); } else if (!NUR.has(n)) this._rechne(n, los); }).catch(() => { });
  }
  // Errechnete Schleife, wenn es keine Aufnahme gibt
  _rechne(n, los) {
    const { ctx } = this; if (n === 'markt') this.holen?.('crowd').then(L => { L.forEach((b, i) => { los(b, 0.95 + 0.07 * i, i ? 0.5 : -0.5); }); }).catch(() => { }); else { const sr = RATE[n] || 32000; this.bank.auftrag({ typ: 'umgebung', name: n, sr }).then(K => { const b = ctx.createBuffer(2, K[0].length, sr); K.forEach((d, c) => b.getChannelData(c).set(d)); los(b); }).catch(e => console.warn('Umgebung ' + n + ': ' + e.message)); }
  }
  update(dt = 0.25, t = this.ctx.currentTime) {
    const { A } = this; this.t += dt; const b1 = 0.5 + 0.5 * sin(this.t * 0.11 + this.p[0]), b2 = 0.5 + 0.5 * sin(this.t * 0.047 + this.p[1]), wehen = 0.62 + 0.24 * b1 + 0.24 * b2; // langsames Auf und Ab über den Schleifen
    for (const n of [...Object.keys(REGEL), 'markt']) { const g = n === 'markt' ? A.crowd ** 1.1 * 0.8 : REGEL[n](A) * (n === 'wind' || n === 'laub' || n === 'still' ? wehen : 1); let s = this.S[n]; if (!s) { if (g < 0.03) continue; this._start(n); s = this.S[n]; } if (abs(g - s.ist) > 0.004) { s.ist = g; s.g.gain.setTargetAtTime(g, t, 0.7); if (n === 'wind') s.f.frequency.setTargetAtTime(420 + 4200 * g * g, t, 0.9); if (n === 'markt') s.f.frequency.setTargetAtTime(1300 + 3200 * A.crowd, t, 0.8); } }
    // Nur die eigene laufende Partie kennt die Orte. Menü, Tonprobe und Zwischenszenen behalten ihre Regler.
    const spiel = globalThis.game;
    const g = spiel?.audio?.umgebung === this && spiel.world && spiel.stage?.world === spiel.world && !spiel.busy && !spiel.gast && !spiel.szene ? spiel : null;
    for (const n of ['bach', 'markt']) {
      const s = this.S[n]; if (!s?.p) continue;
      const pan = g && s.ist > 0.004 ? richtung(n, g.world, g.view) : 0;
      if (abs(pan - (s.pan || 0)) > 0.005) { s.pan = pan; s.p.pan.setTargetAtTime(pan, t, 0.2); }
    }
    if (this.ruf) RUFE.forEach(([L, d, f, v, fern], i) => {
      const r = kl(f(A)), dorf = g && L === DORF;
      if (r < 0.04 || (dorf && (!g.speed || g.paused))) return;
      this.uhr[i] -= dt * r * (this.chor && i < 3 ? 0.45 : 1);
      if (this.uhr[i] > 0) return;
      const pegel = v * (0.5 + 0.5 * r);
      if (dorf) {
        this.uhr[i] = d * (0.5 + this.zufall());
        const ort = dorfRuf(g, this.letzterRuf, this.zufall); if (!ort) return;
        this.letzterRuf = ort.id;
        this.ruf(ort.id, { x: ort.x, z: ort.z, vol: pegel * (0.45 + 0.55 * this.zufall()) });
        return;
      }
      this.uhr[i] = max(0.6, -log(1 - 0.98 * this.zufall()) * d);
      this.ruf(L[(this.zufall() * L.length) | 0], { vol: pegel * (0.45 + 0.55 * this.zufall()), pan: (this.zufall() * 2 - 1) * 0.85, fern: kl(fern * (0.6 + 0.6 * this.zufall())) });
    });
  }
}
