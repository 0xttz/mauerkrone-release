// Treffer und Stuerze je nach Richtung des Schlags. Die Zahlen kommen aus Aufnahmen (kampfdaten.js), die Waffen aus der Kampfhaltung der Figur.
import { pose } from './rig.js';
import { becken, clip, folge, mische, ankleFloor } from './bewegung.js';
import { verstaerke, brust, mitBrust } from './kampf-mass.js';
import { STOSS, STOSS_FELDER, STURZ, STURZ_FELDER } from './kampfdaten.js';

const PI = Math.PI, sin = Math.sin, cos = Math.cos, max = Math.max, cl = v => v < 0 ? 0 : v > 1 ? 1 : v, sm = (x, a, b) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lies = (W, x) => { x = Math.min(W.length - 1, Math.max(0, x)); const i = Math.min(W.length - 2, Math.floor(x)), t = x - i; return W[i].map((v, j) => v + (W[i + 1][j] - v) * t); };

// ---------- Treffer ----------
// Alle Truppen haben eine Treffergeste mit ihrer Waffe (Arme, Schild, Kopf). Darunter liegt der Stoss selbst, je nach Seite: Erst reisst es Brust und Kopf mit, dann geben die Knie nach und ein Fuss faengt den Koerper auf,
// zuletzt richtet sich der Mann auf und tritt zurueck in die Kampfhaltung. Kleine Unregelmaessigkeiten kommen aus Aufnahmen (STOSS).
// seite: V Schlag von vorn, L von links, R von rechts. zieh rechnet eine Geste im alten Mass um
const DAUER = 0.8, STAERKE = { V: 0.55, L: 0.60, R: 0.80 }, TAKT = 1.55;
// s in Sekunden: ruck = der Schlag (schnell da, schnell vorbei), sack = Einknicken danach, weg = wie weit es ihn vom Platz schiebt
const ruck = s => sm(s, 0, 0.075) * (1 - sm(s, 0.14, 0.34)), sack = s => sm(s, 0.10, 0.27) * (1 - sm(s, 0.34, 0.70)), weg = s => sm(s, 0.01, 0.17) * (1 - sm(s, 0.42, 0.76));
const GROSS = { weg: 1.3, tief: 1.2, dreh: 1.15, neig: 1.25, tritt: 1.2 };
export function zucke(geste, seite, zieh) {
  const W = Object.fromEntries(STOSS_FELDER.map((f, i) => [f, STOSS[seite][i]])), k = STAERKE[seite], q = seite === 'L' ? 1 : seite === 'R' ? -1 : 0; let H = null; // q = 1: der Schlag kommt von links
  const lege = (p, u) => { geste.f(p, u); if (!geste.neu) zieh(p); for (const f of ['pel', 'pelR', 'tor', 'head', 'fL', 'fR']) p[f] = [0, 1, 2, 3, 4].slice(0, max(3, p[f].length)).map(i => p[f][i] || 0); return p; };
  return { id: geste.id + seite, dur: DAUER, hit: 0.1, loop: false, n: 18, arm: geste.arm, neu: 1, f: (p, u) => {
    const s = u * DAUER; if (!H) { H = pose(); H.arm = geste.arm || 0; lege(H, 0); } const kniet = sm(H.pel[1], -0.21, -0.12); lege(p, Math.min(1, s / geste.dur)); if (kniet > 0.5) verstaerke(p, H, GROSS); const vor = brust(p), d = f => lies(W[f], s * 15 * TAKT), w = 1 - sm(s, 0.38, 0.76), wt = 1 - sm(s, 0.30, 0.66), a = d('pel'), r = ruck(s), z = sack(s) * kniet, v = weg(s) * (0.35 + 0.65 * kniet); // wer schon kniet, sackt nicht weiter
    for (let i = 0; i < 3; i++) p.pel[i] += a[i] * k * w * (0.3 + 0.7 * kniet); for (const f of ['pelR', 'tor', 'head']) { const b = d(f); for (let i = 0; i < 3; i++) p[f][i] += b[i] * k * wt; }
    const n = q ? 0.45 : 1; p.pel[0] -= 0.085 * q * v; p.pel[1] -= 0.018 * r + 0.085 * z; p.pel[2] -= 0.115 * n * v; p.pelR[0] += -0.10 * n * r + 0.12 * z; p.pelR[1] += -0.20 * q * v; p.pelR[2] += 0.10 * q * v;
    p.tor[0] += -0.30 * n * r + 0.26 * z; p.tor[1] += -0.26 * q * r; p.tor[2] += 0.26 * q * r + 0.08 * q * z; p.bru = (p.bru || [0, 0, 0]).map((e, i) => e + [-0.14 * n * r + 0.12 * z, -0.10 * q * r, 0.12 * q * r][i]); p.nek = (p.nek || [0, 0, 0]).map((e, i) => e + [0.12 * n * r - 0.06 * z, 0, -0.14 * q * r + 0.10 * q * z][i]); p.head[0] += 0.10 * n * r - 0.02 * z; p.head[1] += 0.34 * q * v; p.cL = [0.14 * r, 0.06 * r]; p.cR = [0.14 * r, 0.06 * r];
    if (!mitBrust(p, vor) && p.tr?.at?.[3]) p.tr = { ...p.tr, at: p.tr.at.map((e, i) => i < 3 ? e + (brust(p).t[i] - vor.t[i]) * (i === 1 ? 0.6 : 0.9) : e) }; // der Schaft folgt der Brust, sonst reichen die Arme nicht hin
    // Der Fuss auf der abgewandten Seite tritt nach und faengt den Koerper: von vorn der hintere, von links der rechte, von rechts der linke
    const fuss = q < 0 ? 'fL' : 'fR', t = sm(s, 0.05, 0.21) - sm(s, 0.50, 0.74), hub = Math.sin(PI * cl((s - 0.05) / 0.16)) * 0.045 + Math.sin(PI * cl((s - 0.50) / 0.24)) * 0.030; p[fuss][0] -= (q ? 0.120 * q : 0.012) * t * kniet; p[fuss][2] -= (q ? 0.045 : 0.165) * t * kniet; p[fuss][1] += hub * kniet; p[fuss][3] += kniet * 0.25 * Math.sin(PI * cl((s - 0.05) / 0.16));
    for (const f of ['fL', 'fR']) p[f][1] = max(p[f][1], ankleFloor(p[f][3])); p.pel[1] = becken(p, p.pel[1], 0.992, 0.002);
  } };
}

// ---------- Stuerze ----------
// Der Koerper dreht sich im Fallen um seine Achse, weil der Schlag eine Seite trifft. Die Fuesse stehen noch und kommen einzeln nach
const drehe = (v, w) => v && [v[0] * cos(w) + v[2] * sin(w), v[1], v[2] * cos(w) - v[0] * sin(w), ...v.slice(3)];
function gedreht(f, winkel) {
  return (p, u) => {
    f(p, u); const w = winkel * sm(u, 0.06, 0.66); p.pel = drehe(p.pel, w); p.pelR = [p.pelR[0], p.pelR[1] + w, p.pelR[2]];
    for (const [k, kn, a] of [['fL', 'kL', winkel > 0 ? 0.20 : 0.36], ['fR', 'kR', winkel > 0 ? 0.36 : 0.20]]) { const z = sm(u, a, a + 0.26), q = winkel * z; p[k] = drehe(p[k], q); p[k][4] = (p[k][4] || 0) + q; p[k][1] += 0.022 * sin(PI * z); p[kn] = drehe(p[kn], q); }
    for (const k of ['tr', 'tl']) { const t = p[k]; if (t?.at?.[3]) p[k] = { ...t, at: drehe(t.at, w), r: [t.r[0], t.r[1] + w, t.r[2]] }; }
    if (u < 0.66) p.pel[1] = becken(p, p.pel[1], 0.997, 0.002);
  };
}
export function stuerze(once, { hinfallen, vornueber, gleiten, steht }) {
  const N = { neu: 1, n: 28 }, A = (p, u) => { hinfallen(p, u); gleiten(p, u); }, B = (p, u) => { vornueber(p, u); gleiten(p, u, 0.17); };
  once('fallHL', 1.20, 0.78, gedreht(A, -1.15), N); once('fallHR', 1.10, 0.78, gedreht(A, 1.15), N); once('fallVL', 1.30, 0.82, gedreht(B, 1.10), N); once('fallVR', 1.40, 0.82, gedreht(B, -1.10), N);
  // Nach der Aufnahme: der Koerper kippt fast gestreckt nach hinten, die Fuesse fliegen vor. Am Ende liegen die Beine wie bei fallA, sonst verfaengt sich ein langes Kleid
  const P = STURZ[0].map((_, i) => { const p = pose(); STURZ_FELDER.forEach((k, j) => { p[k] = STURZ[j][i].slice(); }); p.lie = sm(i, 3, 8); p.skirt = 0.92 - 0.32 * sm(i, 3, 9); return p; }), roh = clip(folge((p, u) => Object.assign(p, structuredClone(P[Math.round(u * 15)])), 16)), D = 1.15;
  once('fallHB', D, 0.72, (p, u) => { const q = pose(), h = pose(); steht(h); roh(q, cl((u * D - 0.06) / 1.0)); Object.assign(p, mische(h, q, sm(u, 0, 0.20))); const e = pose(), z = sm(u, 0.40, 0.78); hinfallen(e, 1); for (const b of ['fL', 'fR']) for (const i of [0, 2]) e[b][i] += p.pel[i] - e.pel[i]; for (const b of ['fL', 'fR', 'kL', 'kR']) p[b] = p[b].map((v, i) => v + ((e[b][i] || 0) - v) * z); if (z > 0) p.pel[1] += (e.pel[1] - p.pel[1]) * z; gleiten(p, Math.min(1, u < 0.1 ? u : 0.1 + (u - 0.1) * 1.5)); p.pelR[0] = Math.max(-1.52, p.pelR[0]); if (u < 0.3) p.pel[1] = becken(p, p.pel[1], 0.995, 0.002); }, N);
}
