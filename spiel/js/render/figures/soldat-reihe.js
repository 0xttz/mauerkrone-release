// Was Soldaten im Glied tun, solange sie nicht zuschlagen. Aus jeder Kampfhaltung (stile-*.js) entstehen hier mehrere Stände und kleine Handlungen, die ohne Naht aneinander anschließen:
//   vorn     angespannt: ducken, Schild nachfassen, umtreten, eine Finte, ein Blick zum Nebenmann
//   hinten   unruhig und neugierig: Waffe steil, auf den Zehen über die Schulter spähen, gegen den Vordermann drücken, Standbein wechseln, den Nachbarn anstoßen, sich umsehen
//   wankt    der Mut ist fort: Schild hoch, zurückgelehnt, halbe Schritte nach hinten, der Blick geht zum Fluchtweg
// Jeder Stand liegt als kurze Schleife in der Knochentafel, dazwischen Übergänge im Ring. Die Spielpläne (spiel, siehe figures.js) sind nur Listen darauf: Jeder Mann hat seine eigene Folge, seinen Einstieg und sein Tempo, das kostet keinen Speicher.
// Eigene Handlung dazu: ein Eintrag in GESTE und sein Buchstabe in einem PLAN. Rein: ohne three.js und ohne DOM.
import { pose } from './rig.js';
import { kopie } from './stil-kit.js';
import { stelle, aufstand } from './soldat-haltung.js';

const { sin, PI } = Math, cl = (v, a, b) => v < a ? a : v > b ? b : v, sm = (x, a, b) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, S = u => sin(2 * PI * u);
const huegel = (u, a, b, c, d) => sm(u, a, b) * (1 - sm(u, c, d)); // steigt von a bis b, fällt von c bis d
const plus = (...L) => { const r = {}; for (const [v, f = 1] of L) for (const k in v) r[k] = (r[k] || 0) + v[k] * f; return r; };

// Womit steht er da? Danach richtet sich, wie weit die Waffe mitgeht
export const WAFFE = { spearman: 'sp', javelin: 'sp', swordsman: 'sh', maceman: 'sh', lord: 'sh', bandit: 'sh', pikeman: 'pk', militia: 'sf', monk: 'sf', axeman: 'th', halberdier: 'th', sapper: 'th', banner: 'bn', archer: 'bw', ranger: 'bw', poacher: 'bw', xbowman: 'xb', pavisier: 'xb' };
const W = (sh, sp, pk, th, bw, xb, bn, o) => ({ sh, sp, pk, th, bw, xb, bn, o: o || {} });

// ---------- Stände: Körper für alle, Waffe je Art ----------
const STAND = {
  // vorn
  A: [{}, W({}, {}, {}, {}, {}, {}, {})],
  B: [{ tief: 0.050, z: 0.018, n: 0.13, kn: -0.03, su: 0.050, sz: 0.012, sk: 0.06, hs: 0.10, rz: -0.035, lz: 0.02 }, W({ wp: 0.45, wy: 0.02, wz: -0.06 }, { wp: -0.05, wy: -0.045, wz: -0.06 }, { wp: -0.05, wy: -0.03, wz: -0.06 }, { wp: 0.35, wy: 0.05, wz: -0.04 }, { wy: -0.04, wp: -0.15 }, { wp: 0.35, wy: 0.05 }, { wp: -0.07 })],
  C: [{ tief: -0.018, z: -0.030, n: -0.07, py: 0.22, kd: 0.10, su: -0.075, sd: 0.30, sx: 0.025, rz: 0.045, lz: -0.02 }, W({ wp: 0.85, wy: 0.035, wz: -0.01 }, { wp: 0.34, wy: 0.02, wz: -0.02 }, { wp: 0.03, wy: 0.035, wd: -0.10, wz: -0.03 }, { wp: -0.30, wy: -0.03 }, { wy: -0.09, wp: -0.35, wx: 0.03 }, { wp: -0.45, wy: -0.04 }, { wp: 0.09 }, { su: -0.05 })],
  D: [{ tief: 0.022, x: 0.026, z: 0.012, py: -0.24, n: 0.05, r: 0.07, kd: -0.05, su: 0.015, sd: -0.20, sz: 0.02, lx: 0.028, lz: 0.040, rx: 0.018, rz: -0.03 }, W({ wp: -0.38, wy: -0.02, wz: 0.045, wd: 0.15 }, { wp: 0.10, wy: 0.055, wz: 0.055 }, { wp: 0.02, wz: 0.06, wy: -0.03, wd: 0.10 }, { wd: 0.45, wp: 0.10 }, { wp: 0.25, wy: 0.05, wz: 0.03 }, { wd: 0.30, wp: 0.10 }, { wd: 0.15, wp: -0.04 }, { sx: 0.03 })],
  // hinten
  a: [{ tief: -0.020, n: -0.09, py: 0.24, d: 0.06, su: -0.11, sd: 0.42, sx: 0.035, sz: -0.02, lz: -0.045, rz: 0.055, kn: -0.03 }, W({ wp: 1.00, wy: 0.02, wz: -0.02 }, { wp: 0.40, wy: 0.02 }, { wp: 1.02, wy: -0.10, wx: -0.03, wz: 0.05 }, { wp: 0.25, wy: -0.05 }, { wy: -0.12, wp: -0.45, wx: 0.05 }, { wp: 0.75, wy: 0.03 }, { wp: 0.08 }, { su: -0.08, wy: -0.06 })],
  b: [{ tief: -0.050, x: 0.045, n: 0.03, r: -0.20, pr: -0.05, kd: -0.12, kn: -0.12, su: -0.055, sd: 0.15, lz: -0.05, rz: 0.06, lf: 0.42, rf: 0.50, hs: 0.10 }, W({ wp: 0.55, wy: 0.04 }, { wp: 0.16, wy: 0.04 }, { wp: 0.66, wy: -0.06, wx: -0.03, wz: 0.03 }, { wp: -0.10 }, { wy: -0.06, wp: -0.20 }, { wp: 0.30 }, { wp: -0.06 }, { su: 0.02 })],
  c: [{ tief: 0.060, z: 0.070, n: 0.27, kn: -0.02, su: 0.045, sz: 0.035, sk: -0.05, hs: 0.12, lz: 0.055, rz: -0.075, rf: 0.30 }, W({ wp: 0.30, wy: 0.03, wz: -0.08 }, { wp: -0.42, wy: 0.055, wz: -0.03 }, { wp: 0.22, wy: 0.02, wz: -0.02 }, { wp: 0.45, wy: 0.05, wz: -0.03 }, { wy: 0.02, wp: 0.10 }, { wp: 0.10, wy: 0.02 }, { wp: -0.14 }, { su: 0.03 })],
  d: [{ tief: -0.008, x: -0.045, z: -0.01, n: -0.05, pr: -0.10, r: 0.15, py: 0.30, kd: 0.22, kn: 0.05, su: -0.16, sd: 0.75, sx: 0.045, sz: -0.05, lx: 0.02, lz: -0.02, rz: 0.075, lf: 0.18 }, W({ wp: -1.45, wy: -0.13, wz: 0.01, wx: -0.02 }, { wp: 0.48, wy: 0.00, wx: -0.01 }, { wp: 1.26, wy: -0.12, wx: -0.035, wz: 0.09 }, { wp: -0.55, wy: -0.10 }, { wy: -0.14, wp: -0.70, wx: 0.07 }, { wp: -0.70, wy: -0.07 }, { wp: 0.12, wy: -0.02 }, { su: -0.10, wy: -0.07 })],
  e: [{ tief: 0.005, x: 0.025, py: -0.38, d: -0.22, n: 0.02, kd: -0.52, kn: 0.04, su: -0.07, sd: 0.10, rx: 0.03, rz: -0.02, lz: 0.02, rd: 0.15 }, W({ wp: 0.80, wy: 0.02, wz: -0.01 }, { wp: 0.30, wy: 0.00 }, { wp: 0.84, wy: -0.08, wx: -0.03, wz: 0.04 }, { wp: 0.10, wd: -0.25 }, { wy: -0.10, wp: -0.25 }, { wp: 0.50 }, { wd: -0.15, wp: 0.05 }, { su: -0.04 })],
  // wankt
  u: [{ tief: 0.045, z: -0.055, n: -0.10, kn: 0.10, su: 0.100, sz: -0.01, sk: 0.22, hs: 0.18, lz: -0.05, rz: -0.03, frei: 0.6 }, W({ wp: 0.55, wy: 0.02, wz: -0.09 }, { wp: 0.38, wy: 0.02, wz: -0.09 }, { wp: 0.55, wy: -0.05, wx: -0.02, wz: -0.02 }, { wp: 0.30, wy: 0.07, wz: -0.06 }, { wy: -0.05, wp: -0.25 }, { wp: 0.45, wy: -0.02 }, { wp: 0.22 }, { su: 0.10 })],
  v: [{ tief: 0.030, z: -0.060, x: 0.02, n: 0.02, py: 0.42, d: 0.42, kd: 1.05, su: 0.060, sd: -0.35, sk: 0.12, hs: 0.14, lz: -0.08, rz: 0.02, ld: 0.20 }, W({ wp: 0.80, wy: 0.00, wz: -0.06 }, { wp: 0.48, wy: 0.00, wz: -0.06 }, { wp: 0.80, wy: -0.08, wx: -0.03, wz: 0.00 }, { wp: 0.10 }, { wy: -0.09, wp: -0.35 }, { wp: 0.20, wy: -0.05 }, { wp: 0.30 }, { su: 0.02 })],
  w: [{ tief: 0.105, z: -0.030, n: 0.24, kn: 0.16, su: 0.130, sz: -0.02, sk: 0.10, hs: 0.22, py: -0.10, rz: -0.05 }, W({ wp: 0.75, wy: -0.03, wz: -0.08 }, { wp: 0.30, wy: -0.06, wz: -0.07 }, { wp: 0.40, wy: -0.07, wx: -0.02, wz: -0.03 }, { wp: 0.50, wy: 0.09, wz: -0.05 }, { wy: 0.04, wp: -0.10 }, { wp: 0.70, wy: 0.05 }, { wp: 0.30 }, { su: 0.20, wy: 0.16 })],
};
for (const [k, v] of Object.entries({ a: { wp: 0.08, wy: 0.02 }, b: { wp: -0.06, wy: 0.03 }, c: { wp: -0.18, wy: 0.02, wz: 0.02 }, d: { wp: 0.16, wy: -0.03 }, e: { wp: 0.04, wd: 0.20 } })) STAND[k][1].hp = v; // hp = Langspieß schon aufgerichtet
for (const k in STAND) STAND[k][1].sf = { ...STAND[k][1].pk, ...{ C: { wp: 0.30, wy: 0.02, wd: 0 }, D: { wp: 0.10, wz: 0.05, wy: 0.03, wd: 0 } }[k] }; // sf = Gabel und Stab: kurz genug, um sie auch vorn aufzurichten
// ---------- kleine Handlungen: beginnen und enden in ihrem Stand ----------
// [Stand, Sekunden, u → Zuschlag]. t = Umtreten auf der Stelle: hebt den Fuß in der Mitte
const GESTE = {
  1: ['B', 1.3, u => { const a = huegel(u, 0.05, 0.25, 0.32, 0.46), b = huegel(u, 0.36, 0.50, 0.58, 0.85); return { su: -0.075 * a + 0.050 * b, sk: 0.20 * a - 0.10 * b, hs: 0.20 * b, tief: 0.018 * a - 0.012 * b, r: -0.07 * a, n: 0.04 * a, wp: 0.10 * b }; }], // Schild nachfassen
  2: ['D', 1.2, u => { const a = huegel(u, 0.06, 0.26, 0.30, 0.42), b = huegel(u, 0.32, 0.44, 0.50, 0.80); return { wz: -0.05 * a + 0.115 * b, d: -0.12 * a + 0.24 * b, z: -0.02 * a + 0.034 * b, n: 0.09 * b, tief: 0.02 * b, wp: 0.10 * a - 0.12 * b, lh: 0.022 * huegel(u, 0.26, 0.36, 0.38, 0.48) }; }], // Finte mit Stampfen
  3: ['C', 1.7, u => { const a = huegel(u, 0.05, 0.22, 0.52, 0.74), n = huegel(u, 0.26, 0.34, 0.36, 0.46) + huegel(u, 0.42, 0.50, 0.52, 0.62); return { kd: 0.80 * a, d: 0.14 * a, kn: 0.14 * n, r: 0.05 * a, wp: 0.06 * a, su: 0.03 * a }; }], // Blick und Nicken zum linken Nebenmann
  4: ['a', 2.0, u => { const a = huegel(u, 0.08, 0.28, 0.58, 0.82); return { d: 0.50 * a, py: 0.22 * a, kd: 0.95 * a, x: 0.022 * a, r: 0.06 * a, n: -0.04 * a, wp: 0.05 * a, su: -0.02 * a }; }], // sieht sich um
  5: ['b', 1.9, u => { const a = huegel(u, 0.05, 0.34, 0.56, 0.90); return { r: 0.42 * a, pr: 0.10 * a, x: -0.090 * a, kd: 0.26 * a, kn: -0.08 * a, wp: 0.08 * a, wx: -0.02 * a }; }], // späht links und rechts am Vordermann vorbei
  6: ['c', 1.4, u => { const a = huegel(u, 0.05, 0.20, 0.24, 0.38), b = huegel(u, 0.26, 0.40, 0.52, 0.80); return { wy: -0.03 * a + 0.115 * b, wp: 0.28 * b, n: 0.06 * a - 0.20 * b, kn: -0.20 * b, tief: 0.03 * a - 0.055 * b, su: 0.05 * b, hs: 0.10 * b }; }], // reißt die Waffe hoch und ruft nach vorn
  7: ['d', 1.6, u => { const a = huegel(u, 0.06, 0.20, 0.26, 0.38) + 0.8 * huegel(u, 0.34, 0.46, 0.50, 0.66), k = huegel(u, 0.04, 0.20, 0.62, 0.90); return { r: -0.26 * a, x: 0.070 * a, sx: 0.055 * a, su: 0.05 * a, sd: 0.25 * a, kd: 0.65 * k, kn: 0.10 * a, hs: 0.12 * a }; }], // stößt den Nebenmann mit dem Ellbogen an
  8: ['w', 1.3, u => { const a = huegel(u, 0.10, 0.26, 0.34, 0.56), b = huegel(u, 0.48, 0.60, 0.70, 0.90); return { tief: 0.035 * a - 0.02 * b, n: 0.08 * a, kn: 0.10 * a - 0.25 * b, su: 0.035 * a, r: 0.10 * a, lh: 0.016 * huegel(u, 0.50, 0.60, 0.62, 0.74), kd: 0.30 * b }; }], // zuckt zusammen, lugt wieder hervor
};
// ---------- Pläne: Buchstabe = Stand (Einstieg erlaubt), Ziffer = Handlung. Zwei verschiedene Stände hintereinander = Übergang ----------
const PLAN = {
  vorn: ['AB1BCD2DAA', 'BB1BCDA', 'CC3CDAB1B', 'DD2DABC', 'AAB1CC3D2D'],
  hinten: ['aa4abb5cde', 'bb5bb5cdea', 'cc6cdd7eab', 'dd7ddeeabc', 'eeabc6cdd', 'aa4abcc6de', 'bb5cc6cdea'],
  wankt: ['uuvvw8w', 'vvw8wuu', 'ww8uuvv', 'uvvw'],
  // Schulen und seltene Truppen kommen mit drei Ständen aus
  vornKurz: ['AABBD', 'BBDDA', 'DDAAB', 'AABDD'], hintenKurz: ['aab5bd', 'bb5bda', 'ddaab', 'ab5bdd'],
};
const KNAPP = { vornKurz: { nh: 3, ng: 4 }, hintenKurz: { nh: 3, ng: 4 } }; // sie sieht man selten: weniger Einzelbilder je Abschnitt
const HALT = 1.7, GANG = 0.85, NH = 4, NG = 5, NT = 8; // Sekunden und Einzelbilder: ruhiger Stand, Übergang, Handlung

// Übergang von einem Stand zum nächsten: Erst geht das Gewicht, dann die Füße, die Waffe kommt etwas später und schwingt über
function wechsel(P, Q) {
  const links = ['lx', 'lz', 'ld'].some(k => (P[k] || 0) !== (Q[k] || 0)), rechts = ['rx', 'rz', 'rd'].some(k => (P[k] || 0) !== (Q[k] || 0)), K = [...new Set([...Object.keys(P), ...Object.keys(Q)])];
  const F = { l: rechts ? [0.10, 0.50] : [0.2, 0.75], r: links ? [0.48, 0.90] : [0.2, 0.75] };
  return u => { const v = {}; for (const k of K) { const a = P[k] || 0, b = Q[k] || 0, f = /^[lr][xzdf]$/.test(k) ? F[k[0]] : k[0] === 'w' ? [0.14, 0.88] : k[0] === 'k' ? [0, 0.62] : [0.04, 0.80], t = sm(u, f[0], f[1]), auf = k[0] === 'w' || k[0] === 's' ? 0.10 * huegel(u, 0.60, 0.80, 0.82, 1) : 0; v[k] = a + (b - a) * (t + auf); }
    const h = f => huegel(u, f[0], (f[0] + f[1]) / 2 - 0.02, (f[0] + f[1]) / 2 + 0.02, f[1]); if (links) { v.lh = 0.030 * h(F.l); v.x = (v.x || 0) - 0.018 * h(F.l); } if (rechts) { v.rh = 0.030 * h(F.r); v.x = (v.x || 0) + 0.018 * h(F.r); } return v; };
}
// Ruhig stehen: atmen, das Gewicht pendelt, die Waffe steht nie ganz still
const atmen = (P, i, n) => u => { const w = n > 3 ? S(u) : sin(PI * u), a = w * (i & 1 ? 1 : -1); return plus([P], [{ n: 0.009 * w, hs: 0.03 * w, x: 0.010 * a, pr: 0.022 * a, r: -0.026 * a, kd: 0.09 * S(2 * u) + 0.05 * a, wp: 0.030 * a, su: 0.010 * w }]); }; // mit drei Bildern bleibt nur ein Atemzug hin und her

// Spielplan zu einer Haltung bauen. basis(p) setzt sie fertig im neuen Maß, name = Vorsilbe der Abschnitte, art = PLAN
export function spielplan(CLIPS, name, basis, waffe, art, { arm = 1, mal = 1, stand = STAND, geste = GESTE, plan = PLAN[art], o = {}, halt = HALT, nh = NH, ng = NG, nt = NT, eigen = {} } = {}) {
  let H = null, fuss = null; const hut = () => { if (!H) { H = pose(); H.arm = arm; basis(H); fuss = o.boden ? aufstand(H) : null; } return kopie(H); }, zeig = (id, dur, n, f) => { CLIPS[id] ||= { id, dur, n, loop: false, neu: 1, arm, f: (p, u) => { const q = hut(), a = p.arm; stelle(q, f(u), fuss ? { ...o, steht: fuss } : o); Object.assign(p, q); p.arm = a; } }; return id; };
  const V = {}, st = k => V[k] ||= { frei: 0.85, ...plus([eigen], [stand[k][0], mal], [stand[k][1][waffe] || {}]) }, i = k => k.charCodeAt(0) % 7;
  const steht = k => geste[k] ? geste[k][0] : k; // in diesem Stand beginnt und endet der Abschnitt
  return plan.map(L => { const R = []; for (let j = 0; j < L.length; j++) { const k = L[j], q = steht(k), n = steht(L[(j + 1) % L.length]); // der erste Abschnitt ist immer ein ruhiger Stand: An ihm liest uebergang.js ab, dass die Fuesse stehen
    if (geste[k]) R.push(zeig(`${name}·${k}`, geste[k][1], nt, u => plus([st(q)], [geste[k][2](u)]))); else R.push('*' + zeig(`${name}·${k}`, halt * (0.86 + 0.05 * i(k)), nh, atmen(st(k), i(k), nh)));
    if (n !== q) R.push(zeig(`${name}·${q}${n}`, GANG, ng, wechsel(st(q), st(n))));
  } return R; });
}

// Alle Kampfhaltungen der Fußtruppen. ziehen(p) rechnet Haltungen im alten Maß um. Rückgabe: LAGEN[haltung] = [null, hinten, wankt], die Haltung selbst bekommt den Plan „vorn“
const HAUPT = new Set(['militia', 'spearman', 'pikeman', 'maceman', 'swordsman', 'archer', 'xbowman', 'axeman']);
export function einreihen(CLIPS, { FECHT, STILE, TROOPS }, ziehen) {
  const LAGEN = { bang: {} }, baue = (von, id, w, art) => { const c = CLIPS[von]; CLIPS[id] = { id, dur: c.dur, loop: true, n: c.n, arm: c.arm, neu: 1, f: (p, u) => { c.f(p, u); if (!c.neu) ziehen(p); }, streu: 0.16, spiel: spielplan(CLIPS, id, p => { c.f(p, 0); if (!c.neu) ziehen(p); }, w, art, { arm: c.arm ?? 1, ...KNAPP[art] }) }; return id; };
  for (const id of HAUPT) LAGEN.bang[id] = 1; // diese Truppen weichen auch mit eigenem Gesicht (soldat-marsch.js)
  for (const id in TROOPS) {
    if (TROOPS[id].ride || !FECHT[id]?.guard) continue; const w = WAFFE[id] || 'o', haupt = HAUPT.has(id);
    [FECHT[id], ...(STILE[id] || [])].forEach((y, s) => { const g = y.guard, c = CLIPS[g]; if (!c || LAGEN[g]) return;
      const kurz = s > 0 || !haupt, hinten = kurz && !haupt ? null : baue(id === 'spearman' && !s ? 'block' : g, g + 'Hinten', w, kurz ? 'hintenKurz' : 'hinten'), wankt = kurz ? null : baue(g, g + 'Wankt', w, 'wankt');
      c.streu = 0.16; c.spiel = spielplan(CLIPS, g + 'Vorn', p => { c.f(p, 0); if (!c.neu) ziehen(p); }, w, kurz ? 'vornKurz' : 'vorn', { arm: c.arm ?? 1, ...KNAPP[kurz ? 'vornKurz' : ''] }); LAGEN[g] = [null, hinten, wankt || hinten];
    });
  }
  // Steht ein Kamerad davor, hält der Langspießer die Stange hoch (js/render/pike-guard.js). Auch dabei steht keiner wie der andere
  const h = CLIPS.highPike; h.streu = 0.16; h.spiel = spielplan(CLIPS, 'highPike', p => { h.f(p, 0); if (!h.neu) ziehen(p); }, 'hp', 'hinten', { arm: h.arm ?? 1 });
  return LAGEN;
}
