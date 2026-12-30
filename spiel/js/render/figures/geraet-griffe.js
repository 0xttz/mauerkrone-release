// Bewegungen der Leute am Belagerungsgerät, im neuen Körpermaß (gelenke.js). Wann welche läuft, steht in js/render/geraet-takt.js, wer wo steht, zeichnet js/render/geraet-mannschaft.js.
// Winde und Widder laufen nicht nach der Uhr: Ihre Phase kommt aus dem Drehwinkel der Winde und dem Takt des Balkens, deshalb liegen die Hände auf dem Hebel und am Griffholz.
// Maße der Geräte (Höhe der Achse, Länge der Hebel) wie in js/render/siege.js, geprüft in tests/geraet-mannschaft.mjs. Einhängen: GRIFFE in MEHR (figures.js).
import { B, J, K, S, C, pose, solve, eul, app, add, sub, mul, inv } from './rig.js';
import { CLIPS } from './clips.js';
import { becken, knoechel, nach } from './bewegung.js';

const { sin, cos, max, min, PI } = Math, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = (x, a, b) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = u => u - Math.floor(u), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const GRIFFE = [];
// takt = [Zeit, Bild, …]: liegen die Einzelbilder ungleich dicht, bekommt f beim Backen die Zeit zum Bild (Gegenstück zu imTakt() in figures.js)
const zeit = (T, b) => { let i = 2; while (b > T[i + 1]) i += 2; return T[i - 2] + (b - T[i - 1]) * (T[i] - T[i - 2]) / (T[i + 1] - T[i - 1]); };
const clip = (id, n, dur, f, o) => { CLIPS[id] = { id, n, dur, loop: false, neu: 1, ...o, roh: f, f: o?.takt ? (p, b) => f(p, zeit(o.takt, b)) : f }; GRIFFE.push(id); };
// Stand: [x, z, Drehung, Ferse gehoben] je Fuß, dann das Becken so hoch, wie die Beine es zulassen
const stand = (p, l, r, hoch = -0.006, vor = 0, seit = 0) => { p.fL = knoechel(l[0], l[1], l[2] ?? 0.2, l[3] || 0); p.fR = knoechel(r[0], r[1], r[2] ?? -0.2, r[3] || 0); p.kL = [0.24, 0, 1]; p.kR = [-0.24, 0, 1]; p.pel = [seit, 0, vor]; becken(p, hoch, 0.99, 0.003); };
// Dieselbe Haltung spiegelverkehrt: links wird rechts
const R3 = r => r && [r[0], -(r[1] || 0), -(r[2] || 0), ...(r[3] === undefined ? [] : [-r[3]])], X = v => v && [-v[0], ...v.slice(1)], F5 = f => [-f[0], f[1], f[2], f[3], -f[4]];
const spiegel = f => (p, u) => { f(p, u); for (const k of ['pelR', 'tor', 'bru', 'nek', 'head']) p[k] = R3(p[k]); p.pel[0] = -p.pel[0]; for (const [a, b, g] of [['hL', 'hR', X], ['eL', 'eR', X], ['kL', 'kR', X], ['fL', 'fR', F5], ['aL', 'aR', v => v], ['cL', 'cR', v => v], ['wL', 'wR', v => v && [v[0], -v[1], -(v[2] || 0)]]]) { const q = p[a]; p[a] = g(p[b]); p[b] = g(q); } };
// Blick: Kopf im Raum statt am Rumpf, damit ein gebeugter Mann trotzdem nach vorn oder auf seine Hände schaut
const blick = (p, neig, dreh, k = 0.8) => { p.head = [(neig - p.pelR[0] - p.tor[0] - (p.bru ? p.bru[0] : 0)) * k, (dreh - p.pelR[1] - p.tor[1]) * k, 0]; };

// ---------- Winde ----------
// y, z = Achse vor dem Mann, r = Griff am Hebel, n = Hebelenden, a0 = Winkel beim Zugreifen (0 oben, wächst auf den Mann zu), c = Anteil des Handtakts am Hebel, breit = Hebel rechts und links statt einer vor der Mitte
const winde = (id, y, z, r, n, a0, c, breit = 0) => {
  const W = 4 * PI / n, hand = (v, s) => { // eine Hand: v = 0 zugreifen, c = loslassen, danach zurück nach oben zum nächsten Hebel
    if (v < c) { const a = a0 + v * W; return [s * (breit || 0.022), y + r * cos(a), z - r * sin(a), 1]; } const q = (v - c) / (1 - c), a = a0 + c * W * (1 - sm(q, 0.05, 0.95)), R = r + 0.03 * sin(PI * q); return [s * ((breit || 0.022) + 0.05 * sin(PI * q)), y + R * cos(a) + 0.02 * sin(PI * q), z - R * sin(a) - 0.03 * sin(PI * q), 1]; };
  clip(id, 24, 1.5, (p, u) => {
    const v = wrap(u - a0 / W), L = hand(v, 1), R = hand(wrap(breit ? v : v + 0.5), -1), hoch = ((L[1] + R[1]) / 2 - y) / r, vor = ((L[2] + R[2]) / 2 - z) / r, zug = breit ? S(v + 0.05) : 0, dz = (L[2] - R[2]) / r;
    stand(p, [0.075, 0.075, 0.12], [-0.08, -0.115, -0.45, 0.10 + 0.12 * max(0, vor + 0.4)], breit ? -0.03 - 0.05 * max(0, -hoch) : -0.035 - 0.022 * max(0, -hoch - vor), 0.02 + 0.035 * vor, 0.012 * dz);
    p.pelR = [0.12 + 0.05 * vor, -0.10 * dz, 0.02 * dz]; p.tor = [0.24 + 0.09 * vor - 0.05 * zug, -0.17 * dz, 0.05 * dz]; p.bru = [0.10 + 0.05 * vor, -0.05 * dz, 0]; p.cL = [0.03, 0.10]; p.cR = [0.03, 0.10];
    p.hL = L; p.hR = R; p.eL = [0.45, -1, -0.25]; p.eR = [-0.45, -1, -0.25]; /* Ellbogen unten: gezogen wird aus Rücken und Schulter */ blick(p, 0.42 - 0.05 * hoch, 0.05 * dz); p.cape = [0.2, 0, 0.08];
  }, { loop: true, hit: 0 });
};
winde('gWinde', 0.59, 0.36, 0.185, 4, -0.12, 0.58); // Mange
winde('gWindeB', 0.52, 0.36, 0.275, 6, -0.20, 0.58); // Blide
winde('gWindeM', 0.62, 0.35, 0.165, 4, -0.15, 0.58); // Turmmange
winde('gWindeF', 0.77, 0.335, 0.155, 4, 0.05, 0.50, 0.20); // Feuerspringolf: mit beiden Händen
winde('gWindeT', 1.02, 0.335, 0.27, 4, 1.32, 0.36, 0.20); // Turmspringolf: Die Achse liegt über dem Kopf, gezogen wird unten

// ---------- Schuss ----------
// Leine in beiden Händen, leicht in den Knien, der Blick geht nach vorn zum Ziel
const LEINE = [[0.035, 0.625, 0.235, 1], [-0.045, 0.585, 0.165, 1]];
const greif = (p, b = 0) => { stand(p, [0.085, 0.105, 0.05], [-0.095, -0.105, -0.75], -0.034 - 0.004 * b, 0.012); p.pelR = [0.05, -0.18, 0]; p.tor = [0.10 + 0.012 * b, -0.10, 0]; p.bru = [0.05 - 0.02 * b, 0, 0]; p.hL = [...LEINE[0]]; p.hR = [...LEINE[1]]; p.eL = [0.9, -0.7, -0.3]; p.eR = [-0.9, -0.7, -0.4]; p.cape = [0.12, 0, 0.06]; };
clip('gGreif', 20, 3.2, (p, u) => { greif(p, S(u)); blick(p, -0.06, -0.55 + 0.35 * K(u, 0.3, 0, 0.42, 1, 0.7, 1, 0.82, 0), 0.9); }, { loop: true });
// Ruck: Das Gewicht fällt nach hinten, die Leine kommt an die Hüfte, dann zieht er den Kopf ein, weil der Balken losgeht
clip('gZieh', 24, 1.15, (p, u) => {
  const r = K(u, 0, 0, [0.13, 'o'], 1, 0.36, 1, 0.8, 0), d = K(u, 0.16, 0, 0.34, 1, 0.55, 1, 1, 0.12), g = nach(u, 0.13, 7, 12); greif(p);
  stand(p, [0.085, 0.105, 0.05, 0], [-0.105, -0.105 - 0.075 * sm(u, 0.02, 0.13), -0.8], -0.034 - 0.03 * r - 0.085 * d, 0.012 - 0.085 * r + 0.03 * d); p.pelR = [0.05 - 0.16 * r + 0.12 * d, -0.18 - 0.34 * r, 0]; p.tor = [0.10 - 0.12 * r + 0.30 * d + 0.05 * g, -0.10 - 0.36 * r + 0.10 * d, 0.05 * r]; p.bru = [0.05 + 0.20 * d, -0.06 * r, 0];
  p.hL = mix(LEINE[0], [0.03, 0.60, 0.115, 1], r); p.hR = mix(LEINE[1], [-0.125, 0.545, -0.035, 1], r); if (d > 0) { p.hL = mix(p.hL, [0.075, 0.72 + p.pel[1], 0.17, 1], d * 0.8); } p.cL = [0.16 * d, 0.05]; p.cR = [0.16 * d, 0];
  p.head = mix([-0.10, 0.10, 0], [0.34, 0.42, 0.10], d); p.cape = [0.16 + 0.16 * r, 0, 0.1];
}, { takt: [0, 0, 0.2, 0.36, 0.5, 0.68, 1, 1] });
// Wegducken: Hände über Ohren und Kopf, das Gesicht weg vom Balken. Endet halb aufgerichtet, danach schaut er
const duck = (p, u) => {
  const d = K(u, 0, 0, [0.16, 'o'], 1, 0.52, 1, 0.92, 0.10), z = 0.006 * S(u * 9) * d; stand(p, [0.095, 0.045, 0.3, 0.05 * d], [-0.09, -0.075, -0.3, 0.42 * d], -0.008 - 0.185 * d, 0.015 * d, 0.02 * d); p.pelR = [0.04 + 0.26 * d, 0.30 * d, 0.03 * d]; p.tor = [0.03 + 0.40 * d, 0.30 * d, 0.06 * d]; p.bru = [0.02 + 0.30 * d, 0.06 * d, 0]; p.nek = [0.10 * d, 0, 0]; p.head = [0.32 * d, 0.45 * d, 0.14 * d];
  const h = sm(d, 0.15, 0.85); p.hL = mix([0.165, 0.46, 0.06], [0.085, 0.895 + z, 0.055], h); p.hR = mix([-0.165, 0.46, 0.06], [-0.075, 0.905 - z, 0.03], h); p.eL = [1, -0.3 + 0.4 * h, 0.55 * h - 0.4 * (1 - h)]; p.eR = [-1, -0.3 + 0.4 * h, 0.55 * h - 0.4 * (1 - h)]; p.cL = [0.24 * d, 0.10 * d]; p.cR = [0.24 * d, 0.10 * d]; p.cape = [0.12 + 0.2 * d, 0, 0.08]; p.skirt = 0.95;
};
clip('gDuckL', 22, 0.95, duck); clip('gDuckR', 22, 0.95, spiegel(duck));
// Dem Stein nachsehen: Hand über den Augen, der Kopf folgt der Bahn hinauf und wieder hinunter. Der andere zeigt hinterher
const schau = zeigt => (p, u) => {
  const a = sm(u, 0.02, 0.2), hoch = K(u, 0, 0.15, 0.16, -0.12, 0.42, -0.42, 0.62, -0.34, 0.86, 0.02, 1, 0.03), e = K(u, 0.80, 0, 0.86, 1, 0.94, 0.3), b = S(u * 2); stand(p, [0.075, 0.075, 0.08], [-0.085, -0.075, -0.5, 0.18 * a * (1 - e)], -0.010 - 0.012 * e, 0.03 * a); p.pelR = [0.02, -0.16 * a, 0.02]; p.tor = [0.02 + 0.06 * a + 0.03 * e, -0.05 * a, 0]; p.bru = [0.35 * min(0, hoch) + 0.012 * b, 0, 0];
  blick(p, hoch, 0, 0.92); p.eL = [1, -0.45, -0.35]; p.eR = [-1, -0.2, 0.25]; const s = K(u, 0.02, 0, 0.18, 1, 0.88, 1, 1, 0.35);
  if (zeigt) { p.hR = mix([-0.16, 0.45, 0.05], [-0.150, 0.80 - 0.42 * min(0.1, hoch), 0.30], sm(u, 0.05, 0.24) * (1 - sm(u, 0.70, 0.95))); p.hL = mix([0.16, 0.45, 0.04], [0.150, 0.530, 0.045], a); } else { p.hR = mix([-0.16, 0.45, 0.05], [-0.055, 0.915 - 0.03 * hoch, 0.100 + 0.05 * hoch], s); p.hL = mix([0.16, 0.45, 0.04], [0.152, 0.530, 0.050], a); }
  p.cape = [0.12, 0, 0.06];
};
clip('gSchau', 24, 2.7, schau(0)); clip('gZeig', 24, 2.7, schau(1));

// ---------- Stein ----------
// Vor dem Bauch getragen. Dieselben Hände wie beim Gehen mit Last ('carry'), damit der Stein beim Losgehen nicht springt
const GEH = (() => { const q = pose(); CLIPS.carryF.f(q, 0); solve(q); return [q.hL, q.hR]; })(), LAST = [GEH[0].slice(0, 3), GEH[1].slice(0, 3)];
const last = (p, k = 1) => { p.hL = [...LAST[0]]; p.hR = [...LAST[1]]; p.eL = [0.7, -0.6, -0.3]; p.eR = [-0.7, -0.6, -0.3]; p.cL = [-0.02 * k, 0.05]; p.cR = [-0.02 * k, 0.05]; };
const halten = (p, b = 0) => { stand(p, [0.085, 0.04, 0.24], [-0.085, -0.03, -0.24], -0.022 - 0.003 * b, 0.014); p.pelR = [-0.03, 0, 0]; p.tor = [-0.09, 0, 0.012 * b]; p.bru = [0.02 - 0.02 * b, 0, 0]; p.head = [0.06, 0, 0]; last(p); };
clip('gHalten', 16, 2.2, (p, u) => { halten(p, S(u)); p.head[1] = 0.12 * S(u); }, { loop: true });
// Handziel aus dem Brustraum in den Modellraum, damit Hände zwischen „am Körper“ und „am Boden“ wandern können
const welt = (p, v) => { const Rp = eul(p.pelR), Rt = mul(Rp, eul(p.tor)), Rb = p.bru ? mul(Rt, eul(p.bru)) : Rt, tb = add(add(add(J[B.PEL], p.pel), app(Rp, sub(J[B.TOR], J[B.PEL]))), app(Rt, sub(J[B.BRU], J[B.TOR]))); return add(tb, app(Rb, sub(v, J[B.BRU]))); };
// Schwer: in die Hocke, Stein umfassen, aus den Beinen heben, an den Bauch ziehen, Gewicht zurück
const BODEN = [[0.105, 0.135, 0.300], [-0.105, 0.135, 0.300]];
clip('gHeben', 24, 1.5, (p, u) => {
  const d = K(u, 0, 0, 0.30, 1, 0.44, 1, 0.80, 0.05, 1, 0), v = sm(u, 0.43, 0.78), ruck = nach(u, 0.44, 4, 7) * 0.02, h = pose(); halten(h);
  stand(p, [0.115, 0.075, 0.38, 0.10 * d], [-0.115, 0.02, -0.38, 0.30 * d], mix([-0.022], [-0.240], d)[0] + ruck, 0.014 - 0.03 * d); p.kL = [0.24 + 0.5 * d, 0, 1]; p.kR = [-0.24 - 0.5 * d, 0, 1]; p.pelR = [-0.03 + 0.42 * d, 0, 0]; p.tor = [-0.09 + 0.52 * d - 0.07 * sin(PI * v), 0, 0]; p.bru = [0.02 + 0.26 * d, 0, 0]; blick(p, 0.10 + 0.55 * d, 0); last(p, 0);
  const s = K(u, 0, 0, 0.26, 1, 1, 1), z = [LAST[0], LAST[1]].map((q, i) => { const am = welt(p, q), hin = mix(mix([(i ? -1 : 1) * 0.165, 0.46, 0.03], BODEN[i], s), am, v); hin[2] += 0.012 * sin(PI * v); return [...hin, 1]; }); p.hL = z[0]; p.hR = z[1]; p.cL = [-0.03, 0.08]; p.cR = [-0.03, 0.08]; p.cape = [0.1 + 0.2 * d, 0, 0.08];
});
// In die Schale der Mange: an die Brust, über den Kopf, auf den Zehen nach vorn, kurz halten
const OBEN = [[0.115, 1.035, 0.265], [-0.115, 1.035, 0.265]];
clip('gHoch', 24, 0.9, (p, u) => {
  const a = sm(u, 0, 0.3), b = K(u, 0.26, 0, 0.72, 1); stand(p, [0.08, 0.10, 0.12, 0.30 * b], [-0.085, -0.10, -0.3, 0.55 * b], -0.022 - 0.055 * sin(PI * sm(u, 0.05, 0.42)) + 0.03 * b, 0.014 + 0.045 * b); p.pelR = [-0.03 + 0.05 * b, 0, 0]; p.tor = [-0.09 - 0.05 * a + 0.16 * b, 0, 0]; p.bru = [0.02 - 0.05 * a + 0.05 * b, 0, 0]; blick(p, 0.05 - 0.42 * b, 0); p.cL = [0.05 * a + 0.22 * b, 0.05]; p.cR = [0.05 * a + 0.22 * b, 0.05];
  const Z = [LAST[0], LAST[1]].map((q, i) => [...mix(mix(welt(p, q), welt(p, [(i ? -1 : 1) * 0.11, 0.735, 0.16]), a), OBEN[i], b), 1]); p.hL = Z[0]; p.hR = Z[1]; p.eL = [1, -0.55 + 0.4 * b, 0.1]; p.eR = [-1, -0.55 + 0.4 * b, 0.1]; p.cape = [0.08, 0, 0.05];
});
// In die Schleudertasche der Blide: über den Schwellbalken gebeugt, ablegen, nachschieben, aufrichten
const TIEF = [[0.10, 0.285, 0.455], [-0.10, 0.285, 0.455]];
clip('gTief', 24, 1.2, (p, u) => {
  const d = K(u, 0, 0, 0.52, 1, 0.8, 1), s = 0.5 * nach(u, 0.6, 2, 5); stand(p, [0.095, 0.055, 0.18, 0.12 * d], [-0.10, -0.10, -0.35, 0.40 * d], -0.022 - 0.105 * d, 0.014 + 0.05 * d); p.kL = [0.4, 0, 1]; p.kR = [-0.4, 0, 1]; p.pelR = [-0.03 + 0.55 * d, 0, 0]; p.tor = [-0.09 + 0.62 * d, 0, 0]; p.bru = [0.02 + 0.34 * d, 0, 0]; blick(p, 0.10 + 0.6 * d, 0); last(p, 0); p.cL = [0, 0.05 + 0.2 * d]; p.cR = [0, 0.05 + 0.2 * d];
  const Z = [LAST[0], LAST[1]].map((q, i) => [...mix(welt(p, q), add(TIEF[i], [0, 0, 0.02 * s]), sm(u, 0.05, 0.56)), 1]); p.hL = Z[0]; p.hR = Z[1]; p.cape = [0.1 + 0.3 * d, 0, 0.12]; p.skirt = 0.96;
});
// Speer in die Rinne legen: vom Gürtel hinauf, vorlegen, mit der flachen Hand andrücken. y = Höhe der Rinne
const speer = (id, y, z) => clip(id, 20, 0.7, (p, u) => {
  const a = K(u, 0, 0, 0.42, 1, 0.82, 1, 1, 0.8), d = K(u, 0.44, 0, 0.58, 1, 0.75, 0), t = sm(y, 0.9, 1.08) * a; stand(p, [0.085, 0.085, 0.1, 0.35 * t], [-0.085, -0.085, -0.4, 0.2 * a + 0.35 * t], -0.012 + 0.01 * a, 0.03 * a); p.pelR = [0.03, 0, 0]; p.tor = [0.04 + 0.12 * a, 0.05 * d, 0]; p.bru = [0.05 * a, 0, 0]; blick(p, 0.25 - 0.4 * t, 0);
  p.hL = [...mix([0.155, 0.55, 0.14], [0.150, y + 0.035 - 0.02 * d, z], a), 1]; p.hR = [...mix([-0.155, 0.55, 0.14], [-0.150, y + 0.035 - 0.02 * d, z], a), 1]; p.eL = [1, -0.6, -0.1]; p.eR = [-1, -0.6, -0.1]; p.cL = [0.2 * t, 0.06]; p.cR = [0.2 * t, 0.06]; p.cape = [0.12, 0, 0.06];
});
speer('gSpeer', 0.86, 0.30); speer('gSpeerT', 1.09, 0.20);

// ---------- Widder ----------
// Am Griffholz unter dem Balken. Die Phase ist der Ausschlag des Balkens selbst (RAMM.von bis RAMM.von + RAMM.weit), denn am Tor führt ihn sturm-tor.js nach dem Widerstand der Flügel. Die Füße stehen, Becken und Rücken gehen mit:
// hinten hängt das Gewicht zurück, vorn liegt der ganze Mann hinter dem Balken. Den Schlag selbst spürt er als Stoß (geraet-mannschaft.js)
export const RAMM = { von: -0.6, weit: 1.2, vor: 0.10, y: 0.60, lang: 1.02 };
clip('gRamm', 32, 0.5, (p, u) => {
  const s = RAMM.von + RAMM.weit * u, q = cl((s - 0.20) / 0.36, -1.25, 1.15), v = max(0, q), r = max(0, -q), y = RAMM.y + RAMM.lang - Math.sqrt(RAMM.lang ** 2 - s * s), z = RAMM.vor + s;
  stand(p, [0.070, 0.175, 0.10], [-0.080, -0.165, -0.55, 0.12 + 0.50 * v], -0.050 - 0.025 * r - 0.030 * v, 0.035 + 0.135 * q); p.pelR = [0.12 + 0.20 * q, -0.10 - 0.06 * q, 0]; p.tor = [0.16 + 0.24 * q, -0.05, 0]; p.bru = [0.10 + 0.10 * q, 0, 0];
  for (const [k, e, x] of [['hL', 'eL', 1], ['hR', 'eR', -1]]) { p[k] = [x * 0.085, y, z, 1]; p[e] = [x * 0.75, -0.55, -0.65 + 0.35 * v]; } p.cL = [0.02 + 0.05 * v, 0.10 * q]; p.cR = [0.02 + 0.05 * v, 0.10 * q]; blick(p, 0.12 + 0.12 * r, 0, 0.75); p.cape = [0.14 + 0.1 * v, 0, 0.08]; p.skirt = 0.95;
});

// ---------- Pause ----------
// Schweiß von der Stirn wischen, das Kreuz strecken, die Hand ausschütteln
clip('gRuh', 48, 8.5, (p, u) => {
  const w = K(u, 0.06, 0, 0.13, 1, 0.24, 1, 0.31, 0), q = K(u, 0.13, -1, 0.23, 1), r = K(u, 0.42, 0, 0.50, 1, 0.64, 1, 0.72, 0), b = S(u * 4), g = K(u, 0, 0, 0.36, 0, 0.44, 1, 0.70, 1, 0.80, 0, 1, 0), s = K(u, 0.80, 0, 0.84, 1, 0.90, 1, 0.95, 0) * S(u * 34);
  stand(p, [0.060 + 0.02 * r, 0.02, 0.2, 0.14 * g * (1 - r)], [-0.066 - 0.02 * r, -0.02, -0.3, 0.20 * (1 - g)], -0.010 - 0.010 * (1 - r), 0.02 * r, 0.026 - 0.042 * g); p.pelR = [0.02 - 0.12 * r, 0.04 - 0.08 * g, (0.06 - 0.11 * g) * (1 - r)]; p.tor = [0.08 - 0.20 * r + 0.012 * b, -0.04, (-0.08 + 0.15 * g) * (1 - r)]; p.bru = [0.10 - 0.24 * r - 0.022 * b + 0.05 * w, 0, 0]; p.cL = [0.018 * b, -0.10 * r]; p.cR = [0.018 * b + 0.06 * w, -0.10 * r];
  p.head = [0.10 * (1 - r) + 0.12 * w - 0.30 * r, -0.10 * w * q + K(u, 0.72, 0, 0.79, 0.5, 0.92, 0.45, 1, 0), 0.05 * w]; p.eL = [1, -0.4, -0.7]; p.eR = [-1, -0.1 - 0.5 * r, 0.35 - 1.05 * r];
  p.hL = mix([0.158, 0.455 + 0.006 * b, 0.045], [0.105, 0.560, -0.085], r); p.hR = mix(mix([-0.160 - 0.006 * s, 0.450 + 0.008 * s, 0.050], [-0.020 + 0.060 * q, 0.905, 0.105 - 0.018 * q * q], w), [-0.105, 0.560, -0.085], r); p.cape = [0.10, 0, 0.05];
}, { loop: true, streu: 0.12 });
// Mit beiden Händen auf ein Holz des Geräts gestützt (Höhe 0,575 wie beim Schieben): schnaufen, den Kopf hängen lassen, wieder aufschauen
clip('gStuetz', 32, 5.2, (p, u) => {
  const b = S(u * 3), h = K(u, 0, 0, 0.12, 0, 0.24, 1, 0.50, 1, 0.62, 0, 1, 0), d = K(u, 0.62, 0, 0.72, 1, 0.88, 0.8, 1, 0); stand(p, [0.075, 0.105, 0.12], [-0.085, -0.115, -0.4, 0.22], -0.030 - 0.004 * b, 0.05); p.pelR = [0.16, -0.05, 0.02]; p.tor = [0.26 + 0.03 * h + 0.014 * b, 0.02, 0]; p.bru = [0.10 + 0.07 * h - 0.026 * b, 0, 0]; blick(p, 0.05 + 0.60 * h, 0.40 * d, 0.85);
  p.hL = [0.100, 0.578, 0.335, 1]; p.hR = [-0.100, 0.578, 0.335, 1]; p.eL = [0.9, -0.5, -0.1]; p.eR = [-0.9, -0.5, -0.1]; p.cL = [0.05 + 0.014 * b, 0.06]; p.cR = [0.05 + 0.014 * b, 0.06]; p.cape = [0.1, 0, 0.06];
}, { loop: true, streu: 0.12 });
