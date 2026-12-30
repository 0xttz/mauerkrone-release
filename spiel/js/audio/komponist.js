// Der Komponist: erfindet Tänze, Weisen und Choräle nach Regeln des 13. Jahrhunderts. Reine Rechnung, läuft überall.
// Zeit in Einheiten E: drei sind eine Perfektion, sechs ein Takt. Tonstufen sind die sieben weißen Töne ab d (0), siehe instrumente.js.
// Aufbau wie eine Estampie: mehrere Puncta, jedes zweimal, erst mit offenem, dann mit geschlossenem Schluss; Lieder in Barform A A B.
import { Zufall, kl } from './dsp.js';
import { hz } from './instrumente.js';
const { abs, min, max, floor, round, sin, PI } = Math;

// ---------- Tonvorrat ----------
// Zusammenklänge als Stufen über dem Grundton: T Grund, C Gegenklang einen Ton tiefer, M Terz, S Quarte, V Quinte. auf: offene Schlüsse [Stufe, Klang]
const KLANG = { T: [0, 2, 4], C: [-1, 1, 3], M: [2, 4, 6], S: [3, 5, 7], V: [4, 6, 8], N: [1, 3, 5] }, TIEF = { T: 0, C: -1, M: 2, S: -4, V: -3, N: 1 };
export const MODUS = {
  dorisch: { f: 7, bord: [0, 4, 7], plan: ['TTCT', 'TCTC', 'TSCT', 'TMCT', 'TTSC', 'TCMC'], weg: ['SC', 'MC', 'TC', 'VC'], auf: [[1, 'V'], [4, 'T'], [1, 'V']] },
  mixolydisch: { f: 10, bord: [-4, 0, 3], plan: ['TTCT', 'TCTC', 'TCST', 'TTCC', 'TSCT'], weg: ['SC', 'TC', 'VC', 'CC'], auf: [[1, 'V'], [4, 'V'], [1, 'V']] },
  aeolisch: { f: 4, bord: [-3, 1, 4], plan: ['TTCT', 'TMCT', 'TCMC', 'TSCT', 'TTSC'], weg: ['MC', 'SC', 'TC'], auf: [[1, 'V'], [4, 'T'], [1, 'V']] },
  phrygisch: { f: 8, bord: [-6, -2, 1], plan: ['TTCT', 'TCTC', 'TNCT', 'TCNC', 'TSNC'], weg: ['SN', 'CN', 'MC', 'NC'], auf: [[1, 'N'], [3, 'S'], [-1, 'C']] },
};
const mod7 = s => ((s % 7) + 7) % 7, tritonus = (a, b) => { const d = abs(a - b); return (d === 3 || d === 4) && mod7(a) + mod7(b) === 7 && (mod7(a) === 2 || mod7(a) === 5); };
const wahl = (R, L) => { let s = 0; for (const x of L) s += x[1]; let u = R.n() * s; for (const x of L) if ((u -= x[1]) < 0) return x[0]; return L[0][0]; };

// ---------- Rhythmus: Zellen für eine Perfektion ----------
const ZELLE = {
  karg: [[[3], 5], [[2, 1], 3], [[1, 1, 1], 0.4]], ruhig: [[[2, 1], 5], [[3], 3], [[1, 1, 1], 1.8], [[1, 2], 0.7]],
  tanz: [[[2, 1], 5], [[1, 1, 1], 4.5], [[3], 0.8], [[1, 2], 0.5], [[1, 0.5, 0.5, 1], 0.7]], wild: [[[1, 1, 1], 5], [[2, 1], 4], [[0.5, 0.5, 1, 1], 1.4], [[3], 0.7], [[1, 1, 0.5, 0.5], 1]],
};
// Ein Motiv aus vier Zellen: abwechslungsreich, aber nicht wirr
function motiv(R, stil) { for (let i = 0; ; i++) { const M = [0, 1, 2, 3].map(() => wahl(R, ZELLE[stil])), a = new Set(M.map(String)).size; if (i > 20 || (a >= 2 && a <= 3 && String(M[0]) !== '1,2')) return M; } }

// ---------- Melodie ----------
const SPRUNG = [1.25, 0, 0.5, 1.6, 2.2, 4.5, 5.5, 3], kosten = (a, b) => (SPRUNG[abs(a - b)] ?? 9) + (tritonus(a, b) ? 6 : 0);
// k Zwischentöne auf dem Weg von s nach t: der singbarste Weg, mit etwas Laune
function weg(R, s, t, k, lo, hi) { let gut = 1e9, W = null; const geh = (L, c) => { if (c >= gut) return; const v = L.length ? L[L.length - 1] : s; if (L.length === k) { c += kosten(v, t); if (c < gut) { gut = c; W = L; } return; } for (let x = max(lo, v - 3); x <= min(hi, v + 3); x++) geh([...L, x], c + kosten(v, x) + R.n() * 1.1); }; geh([], 0); return W || Array(k).fill(s); }
const KONTUR = { bogen: u => 1 + 4 * sin(PI * u), fall: u => 6.5 - 5 * u, stieg: u => 0.5 + 5 * u, welle: u => 2.2 + 2.4 * sin(u * 7), hoch: u => 5 + 3 * sin(PI * u), tal: u => 5 - 4.5 * sin(PI * u) };
// Gerüst: je Perfektion ein Hauptton, auf schweren Zeiten aus dem Klang des Takts
function geruest(R, plan, kontur, f, lo, hi, vor) {
  const G = [], n = plan.length * 2, K = KONTUR[kontur]; for (let i = 0; i < n; i++) { const L = KLANG[plan[i >> 1]].map(mod7), z = f + K(i / (n - 1)); let gut = 1e9, W = vor; for (let s = lo; s <= hi; s++) { const drin = L.includes(mod7(s - f)); if (!(i & 1) && !drin) continue; const d = abs(s - vor), c = abs(s - z) * 0.9 + d * 0.22 + max(0, d - 4) * 3 + (d === 0 ? 1 : 0) + (drin ? 0 : 0.8) + (tritonus(s, vor) ? 2.5 : 0) + R.n() * 1.7; if (c < gut) { gut = c; W = s; } } G.push(W); vor = W; } return G;
}
const ausfuellen = (R, G, zellen, ziel, lo, hi, p0 = 0) => { const L = []; G.forEach((s, i) => { const Z = zellen[i % zellen.length], w = weg(R, s, G[i + 1] ?? ziel, Z.length - 1, lo, hi); let p = p0 + i * 3; Z.forEach((n, j) => { L.push({ p, n, s: j ? w[j - 1] : s, h: j ? 0 : 1 }); p += n; }); }); return L; };
// Schlussformeln über dem Grundton: [Stufe, Länge]. Der letzte Ton des geschlossenen Schlusses wird zweimal angeschlagen
const ZU = [['TS', [[2, 2], [1, 1], [0, 2], [-1, 1], [0, 3], [0, 2]]], ['TC', [[4, 1], [3, 1], [2, 1], [1, 2], [-1, 1], [0, 3], [0, 2]]], ['C', [[3, 2], [2, 1], [1, 2], [2, 1], [0, 3], [0, 2]]], ['C', [[1, 2], [2, 1], [1, 1], [0, 1], [-1, 1], [0, 3], [0, 2]]], ['TC', [[2, 1], [3, 1], [2, 1], [1, 2], [0, 1], [0, 3], [0, 2]]]];
const AUF = { 1: [['T', [[2, 2], [3, 1], [2, 2], [0, 1], [1, 5]]], ['T', [[0, 2], [1, 1], [2, 1], [3, 1], [2, 1], [1, 5]]], ['T', [[4, 2], [3, 1], [2, 2], [3, 1], [1, 5]]]], 4: [['TS', [[2, 1], [3, 1], [4, 1], [5, 2], [3, 1], [4, 5]]], ['S', [[3, 2], [4, 1], [5, 1], [4, 1], [3, 1], [4, 5]]]], 3: [['C', [[1, 2], [2, 1], [3, 1], [4, 1], [2, 1], [3, 5]]]], '-1': [['TC', [[2, 1], [1, 1], [0, 1], [1, 2], [0, 1], [-1, 5]]]] };
const formel = (F, f, p) => F.map(([s, n], i) => { const x = { p, n, s: s + f, h: i === 0 || p % 3 === 0 ? 1 : 0, k: 1 }; p += n; return x; });

// Wie gut lässt sich das singen? Kleiner ist besser
function maengel(L, lo, hi) {
  let c = 0, hoch = -99, tief = 99, schritte = 0, gleich = 0, sprung = 0, zack = 0; const n = L.length; for (let i = 0; i < n; i++) { const s = L[i].s; if (s > hoch) hoch = s; if (s < tief) tief = s; if (!i) continue; const d = s - L[i - 1].s, a = abs(d), e = i > 1 ? L[i - 1].s - L[i - 2].s : 0; if (a === 1) schritte++; if (a >= 3) sprung++; if (d * e < 0) zack++; if (a === 0) { gleich++; if (e === 0 && i > 1) c += 2; } if (a >= 5) c += 3.5; if (abs(e) >= 3 && (d * e > 0 || a > 2)) c += 2; if (tritonus(s, L[i - 1].s)) c += 5; if (i > 1 && tritonus(s, L[i - 2].s) && d * e > 0) c += 1.5; if (i > 3 && s === L[i - 2].s && L[i - 1].s === L[i - 3].s) c += 1; }
  const q = schritte / (n - 1), w = hoch - tief; c += q < 0.58 ? (0.58 - q) * 20 : q > 0.88 ? (q - 0.88) * 12 : 0; c += max(0, sprung - n * 0.12) * 1.3 + max(0, zack / (n - 2) - 0.56) * 16; c += w < 5 ? (5 - w) * 1.5 : w > 8 ? (w - 8) * 1.6 : 0; c += max(0, gleich - n * 0.12) * 1.3;
  const oben = L.filter(x => x.s === hoch); c += max(0, oben.length - 2) * 0.8 + (oben[0].h ? 0 : 0.5); const T = new Map(); for (const x of L) { const k = floor(x.p / 6); T.set(k, (T.get(k) || '') + x.s + ':' + x.n + ' '); } c += (T.size - new Set(T.values()).size > 1 ? 2 : 0); if (hoch > hi || tief < lo) c += 9; return c;
}
// Beste von vielen Erfindungen
function erfinde(R, n, mach, lo, hi) { let gut = 1e9, W = null; for (let i = 0; i < n; i++) { const L = mach(); if (!L) continue; const c = maengel(L, lo, hi); if (c < gut) { gut = c; W = L; } } return W; }

// Ein Stück: Kehrreim (Weg und beide Schlüsse) bleibt, die Puncta davor wandern durch die Lagen
export function estampie(R, M, stil, { puncta = 4, lage = 0, konturen = ['bogen', 'fall', 'hoch', 'welle', 'stieg', 'fall'], umfang = [-1, 9] } = {}) {
  const f = M.f + lage, lo = f + umfang[0], hi = f + umfang[1], [aS, aK] = R.p(M.auf), wegK = R.p(M.weg), mot = motiv(R, stil), mot2 = motiv(R, stil), [zuK, zu] = R.p(ZU), [aufK, auf] = R.p(AUF[aS]), P = [];
  const kehr = erfinde(R, 40, () => { const G = geruest(R, wegK, 'fall', f, lo, hi, f + 4); return ausfuellen(R, G, mot2, f + zu[0][0], lo, hi); }, lo, hi);
  for (let k = 0; k < puncta; k++) {
    const plan = R.p(M.plan), kont = konturen[k % konturen.length], z = k % 2 ? [mot[2], mot[1], mot[0], mot[3]] : mot, folge = R.ja(0.5) && plan[2] === 'C' ? -1 : 0, wieder = !folge && R.ja(0.45), ende = kehr[0].s;
    const rumpf = erfinde(R, 70, () => {
      const G = geruest(R, plan, kont, f, lo, hi, k ? f + 4 : f); if (k === 0) G[0] = f + (R.ja(0.7) ? 0 : 4); if (folge) for (let i = 4; i < 7; i++) G[i] = G[i - 4] + folge; const L = ausfuellen(R, G, z, ende, lo, hi);
      if (folge) { const A = L.filter(x => x.p < 9), B = L.filter(x => x.p >= 12 && x.p < 21); if (A.length === B.length) B.forEach((x, i) => { x.s = A[i].s + folge; }); } // Sequenz: dieselbe Wendung einen Ton tiefer
      if (wieder) { const A = L.filter(x => x.p < 6), B = L.filter(x => x.p >= 12 && x.p < 18); if (A.length === B.length) B.forEach((x, i) => { x.s = A[i].s; }); } return L;
    }, lo, hi);
    const an = kehr.map(x => ({ ...x, p: x.p + 24 })), T = 24 + wegK.length * 6; P.push({ takte: T / 6 + 2, rumpf: plan.length, offen: [...rumpf, ...an, ...formel(auf, f, T)], zu: [...rumpf.map(x => ({ ...x })), ...an.map(x => ({ ...x })), ...formel(zu, f, T)], planO: [...plan, ...wegK, aufK, aK], planZ: [...plan, ...wegK, zuK, 'T'] });
  } return P;
}

// Auszieren bei der Wiederholung: Durchgänge, Wechselnoten, Vorschläge. Der Schluss bleibt schlicht
export function verziere(R, L, grad = 0.4) {
  const A = []; L.forEach((x, i) => {
    const t = L[i + 1]; if (!t || x.n < 2 || i > L.length - 4 || !R.ja(grad)) { A.push(R.ja(grad * 0.22) && x.h && i ? { ...x, g: x.s + 1 } : { ...x }); return; } const d = t.s - x.s, r = Math.sign(d) || (R.ja(0.6) ? 1 : -1), T = x.n === 2 ? (R.ja(0.6) ? [1, 1] : [1.5, 0.5]) : x.n === 3 ? R.p([[1, 1, 1], [2, 1], [2, 0.5, 0.5], [1.5, 0.5, 1]]) : null; if (!T) { A.push({ ...x }); return; }
    const N = abs(d) === 2 ? (T.length > 2 ? [x.s - r, x.s + r] : [x.s + r]) : d === 0 ? [x.s + r, x.s] : abs(d) === 1 ? [x.s - r, x.s] : [x.s + r, x.s + 2 * r]; if (T.length === 2 && abs(d) === 1) N[0] = R.ja(0.5) ? x.s - r : t.s + r; let p = x.p; T.forEach((n, j) => { A.push({ ...x, p, n, s: j ? N[j - 1] : x.s, h: j ? 0 : x.h }); p += n; });
  }); return A;
}
// Nur die Haupttöne, auf ganze Perfektionen gedehnt (für Harfe, Chor, zweite Fiedel)
export function kern(L, lang = 3) { const A = []; for (const x of L) if (x.p % lang === 0 || !A.length) A.push({ ...x, n: lang }); for (let i = 0; i < A.length; i++) A[i].n = (A[i + 1]?.p ?? L[L.length - 1].p + L[L.length - 1].n) - A[i].p; return A; }
// Zweite Stimme: gleitet in Quinten und Quarten darunter mit und trifft sich am Ende in Einklang oder Oktave
export function gegen(L, f) { const A = kern(L), n = A.length; return A.map((x, i) => { const m = mod7(x.s); let s = x.s - (m === 2 ? 3 : 4); const r = x.s - f; if (i === n - 1 && abs(r) % 7 === 0) s = x.s; else if (i === n - 2 && abs(A[n - 1].s - f) % 7 === 0) s = mod7(r) === 1 ? x.s - 2 : mod7(r) === 6 ? x.s - 5 : s; if (tritonus(x.s, s)) s--; return { ...x, s }; }); }

// ---------- Vom Blatt zum Spiel ----------
// Zeitkarte: Einheit → Sekunde. Am Ende einer Zeile lässt man sich Zeit, in der Mitte drängt es ein wenig
export function zeitkarte(R, takte, e, { frei = 0.03, ende = 0.1, drang = 0 } = {}) {
  const n = takte * 6, Z = new Float64Array(n + 2); let w = 0; for (let i = 0; i <= n; i++) { const u = i / n; w += 0.12 * (R.w() - w); const x = 1 + frei * (0.8 * w - 0.5 * sin(PI * u)) + ende * kl((i - n + 4) / 4) ** 1.5 - drang * u; Z[i + 1] = Z[i] + e * x; } return p => { if (p < 0) return p * e; const i = min(n, floor(p)); return Z[i] + (Z[i + 1] - Z[i]) * (p - i); };
}
// Art: bogen (Fiedel, Chor), zunge (Bläser), zupf. v Grundstärke, spaet Nachlaufen in s, takt = Betonung
export function noten(R, L, Z, { okt = 0, v = 0.7, art = 'zupf', spaet = 0, streu = 0.007, betont = 0.1, bogen = 0.16, kurz = 0.97, laut = null } = {}) {
  const A = [], E = L.length ? L[L.length - 1].p + L[L.length - 1].n : 1; let bis = 0; L.forEach((x, i) => {
    const y = L[i + 1], u = x.p / E, s = x.s + okt, t = Z(x.p) + spaet + R.w() * streu, e = Z(x.p + x.n), schwer = x.p % 6 === 0 ? 1 : x.p % 3 === 0 ? 0.55 : 0, atem = !y || y.p > x.p + x.n + 0.01 || (x.k && x.n >= 3), nah = i > 0 && abs(L[i - 1].s - x.s) <= 2 && L[i - 1].s !== x.s; let d = (e - Z(x.p)) * (atem ? 0.88 : kurz); const st = kl(v * (1 - bogen + bogen * 1.6 * sin(PI * kl(u * 0.94 + 0.03))) + v * betont * (schwer - 0.35) + (x.s - L[0].s) * 0.008 + R.w() * 0.025, 0.12, 1);
    const bind = nah && !x.g && t - bis < 0.09 && (art === 'bogen' ? (x.p % 3 !== 0 ? R.ja(0.85) : R.ja(0.15)) : art === 'zunge' ? x.p % 3 !== 0 && R.ja(0.45) : false); if (x.g !== undefined && !bind && art !== 'chor') A.push({ t: t - 0.068, d: 0.062, f: hz(x.g + okt), v: st * 0.75 });
    const N = { t, d, f: hz(s), v: st }; if (bind || (x.g !== undefined && art !== 'zupf' && art !== 'chor')) N.b = 1; if (laut) { N.l = laut[i % laut.length]; if (!bind) N.m = 'm'; } A.push(N); bis = t + d;
  }); return A;
}
// Begleitmuster: [Einheit, Ton über dem Bass: 0 Grund, 1 Quinte, 2 Oktave, 3 Dezime, 4 Duodezime, 5 Doppeloktave, Stärke]
const GRIFF = [0, 4, 7, 9, 11, 14];
export const MUSTER = {
  schlicht: [[0, 0, 0.86], [0, 2, 0.6], [3, 1, 0.65]], wiege: [[0, 0, 0.86], [2, 1, 0.55], [3, 2, 0.75], [5, 1, 0.5]], perlen: [[0, 0, 0.86], [1, 1, 0.55], [2, 2, 0.65], [3, 3, 0.75], [4, 2, 0.55], [5, 1, 0.5]], karg: [[0, 0, 0.86], [3, 1, 0.5]], ruhe: [[0, 0, 0.86], [1, 1, 0.6], [2, 2, 0.7]], weit: [[0, 0, 0.86], [1, 2, 0.55], [2, 4, 0.6], [3, 5, 0.7], [5, 4, 0.45]],
  tanz: [[0, 0, 0.86], [2, 1, 0.6], [2, 2, 0.5], [3, 0, 0.8], [5, 1, 0.55], [5, 2, 0.5]], schlag: [[0, 0, 0.86], [0.12, 1, 0.8], [0.24, 2, 0.75], [2, 1, 0.45], [2.1, 2, 0.45], [3, 0, 0.75], [3.12, 1, 0.6], [3.24, 2, 0.6], [5, 2, 0.5]],
};
export function begleitung(R, plan, Z, f, muster, { v = 0.55, okt = 0, anders = 0.2 } = {}) {
  const A = [], b0 = f - 7 * floor((f + 6) / 7) + okt; plan.forEach((k, i) => { const letzte = i === plan.length - 1, m = letzte ? MUSTER.ruhe : R.ja(anders) && i % 4 === 3 ? MUSTER.schlicht : MUSTER[muster]; m.forEach(([p, g, s], j) => { if (j && s < 0.62 && R.ja(0.1)) return; let r = b0 + TIEF[k.length > 1 && p >= 3 ? k[1] : k[0]]; if (r < -7) r += 7; const x = i * 6 + p, F = r + GRIFF[g] - (tritonus(r, r + GRIFF[g]) ? 1 : 0), t = Z(floor(x)) + (x - floor(x)) * (Z(floor(x) + 1) - Z(floor(x))) + R.w() * 0.008, e = Z(min(plan.length * 6, i * 6 + (m[j + 1]?.[0] ?? 6) + 2)); A.push({ t, d: max(0.2, e - t), f: hz(F), v: kl(v * s * (0.9 + 0.2 * sin(PI * (i + 0.5) / plan.length) + 0.1 * R.w()), 0.1, 1) }); }); }); return A;
}
// Schlagwerk aus Zeichenreihen je Takt (sechs Zeichen, Punkt = Pause), letzter Takt einer Zeile darf ausbrechen
export function schlaege(R, takte, Z, M, { v = 0.7, wechsel = null, jede = 4, streu = 0.004 } = {}) {
  const A = []; for (let i = 0; i < takte; i++) { const s = wechsel && i % jede === jede - 1 ? R.p(wechsel) : typeof M === 'function' ? M(i) : M[i % M.length]; for (let j = 0; j < 6; j++) if (s[j] !== '.') { const lang = s[j] === 'r' ? 3 : 1; A.push({ t: Z(i * 6 + j) + R.w() * streu, s: s[j], v: kl(v * (j === 0 ? 1 : j === 3 ? 0.88 : 0.74) * (1 + 0.08 * R.w()), 0.05, 1), d: Z(min(takte * 6, i * 6 + j + lang)) - Z(i * 6 + j) }); } } return A;
}
export { Zufall, hz, mod7, wahl };
