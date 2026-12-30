// Alte Haltungen auf ein neues Koerpermass ziehen.
// Bewegungen (clips.js) und Kampfstile (stile-*.js) geben Handziele, Fuesse und Beckenhoehe in Kacheln an, gemessen am alten Koerper (ALT unten:
// Huefte 0,43, Schulter 0,68, Arm 0,30). zieh(p, m) rechnet eine FERTIGE Haltung, unmittelbar vor solve(), auf die Gelenke um, die das Geruest gerade benutzt:
//   - Knie und Ellbogen behalten ihre Beugung, der Stand wird im gleichen Verhaeltnis breiter wie die Beine laenger
//   - was am Koerper anliegt (Guertel, Brust, Stirn), bleibt am Koerper, was ausgreift, greift mit dem laengeren Arm weiter aus
//   - Winkel, Waffen und Griffstellen auf dem Schaft bleiben, wie sie sind
// Solange das Geruest das alte Mass hat, ist mass() null und zieh() tut nichts.
//
// Einbau an einer Stelle (figures.js, human()):  const M = mass(J, HAND);   c.f(p, u); zieh(p, M); solve(p, out, off);   und  gait: c.gait * (M ? M.bein : 1)
// Neue Bewegungen, die schon im neuen Mass geschrieben sind, tragen neu: 1 am CLIP und werden nicht gezogen.
// Reine Rechnung ohne three.js, geprueft in tests/drill.mjs.
import { eul, mul, app, inv, add, sub, sc, len } from './rig.js';

const O = [0, 0, 0];
export const ALT = {
  HAND: 0.15, LU: 0.15, LT: 0.19, LS: 0.188,
  J: [[0, 0.46, 0], [0, 0.50, 0], [0, 0.735, 0.004], [0.127, 0.680, 0], [0.127, 0.530, 0], [-0.127, 0.680, 0], [-0.127, 0.530, 0], [0.063, 0.43, 0], [0.063, 0.24, 0], [0.063, 0.052, 0], [-0.063, 0.43, 0], [-0.063, 0.24, 0], [-0.063, 0.052, 0],
    [0, 0.48, 0], [0, 0.48, 0], [0, 0.48, 0], [0, 0.48, 0], [0.063, 0.24, 0], [-0.063, 0.24, 0], [0, 0.70, -0.085], [0, 0.44, -0.13], O, O, O, O, O, O, O, O, O, O, O, O],
};
const sm = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// stueckweise gerade durch die Paare [alt, neu]; ausserhalb geht es mit der Steigung ku / ko weiter
const treppe = (P, ku, ko) => x => {
  if (x <= P[0][0]) return P[0][1] + (x - P[0][0]) * ku; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) return P[i - 1][1] + (x - P[i - 1][0]) * (P[i][1] - P[i - 1][1]) / (P[i][0] - P[i - 1][0]);
  const e = P[P.length - 1]; return e[1] + (x - e[0]) * ko;
};
const beid = f => x => (x < 0 ? -f(-x) : f(x)); // gleich fuer links und rechts

// m = Umrechnung oder null, wenn das Geruest noch das alte Mass hat. J = Ruhelage der Gelenke (Nummern 0 bis 12 wie bisher), hand = Ellbogen bis Faustmitte
export function mass(J, hand) {
  const A = ALT.J; if (Math.abs(J[3][1] - A[3][1]) < 1e-4 && Math.abs(J[7][1] - A[7][1]) < 1e-4) return null;
  const lu = J[3][1] - J[4][1], bein = (J[7][1] - J[9][1]) / (ALT.LT + ALT.LS), arm = (lu + hand) / (ALT.LU + ALT.HAND), sx = J[3][0], sy = J[3][1], hx = J[7][0], fy = J[9][1];
  const tiefe = treppe([[0, 0], [0.10, 0.080], [0.30, 0.30 * arm]], 1, arm);
  return {
    bein, arm,
    x: beid(treppe([[0, 0], [A[3][0], sx], [A[3][0] + 0.25, sx + 0.25 * arm]], 1, arm)), z: beid(tiefe),
    // Hoehe am Rumpf: Knoechel, Knie, Huefte, Guertel, Schulter, Kinn, Scheitel. Ueber der Schulter zaehlt am Kopf der Kopf, weiter draussen die Armlaenge
    kopf: treppe([[0, 0], [A[9][1], fy], [A[8][1], J[8][1]], [A[7][1], J[7][1] - 0.012], [A[1][1], J[1][1] - 0.008], [A[3][1], sy], [A[2][1], J[2][1]], [0.95, 0.95]], 1, 1), weit: y => sy + (y - A[3][1]) * (y > A[3][1] ? arm : (arm + 1) / 2),
    // Becken: gebeugt wie die Beine, auf Bank, Stuhl und Boden aber in der echten Hoehe; im Sattel sitzt es obenauf statt im Leder
    becken: treppe([[0, 0], [0.07, 0.062], [0.245, 0.245], [0.36, J[0][1] - (A[0][1] - 0.36) * bein], [A[0][1], J[0][1]], [0.70, 0.780]], 1, 1), px: A[0][1], py: J[0][1],
    J, lang: lu + hand, fuss: (x, s) => s * (hx + (s * x - A[7][0]) * bein * 0.94), hoch: y => fy + (y - A[9][1]) * (y < A[9][1] ? fy / A[9][1] : bein), hx, hy: J[7][1], ax: A[7][0], ay: A[7][1],
  };
}
// Rumpf einer Haltung: a(v) bringt einen Punkt vom Rumpfraum in den Modellraum, e(v) zurueck
const rumpf = (p, J) => { const Rp = eul(p.pelR), R = mul(Rp, eul(p.tor)), t = add(add(J[0], p.pel), app(Rp, sub(J[1], J[0]))); return { R, a: v => add(t, app(R, sub(v, J[1]))), e: v => add(J[1], app(inv(R), sub(v, t))) }; };
// Punkt im Rumpfraum umrechnen. s = 1 linke, -1 rechte Hand: ein gestreckter Arm bleibt gleich weit gestreckt. 0 = kein Arm
const punkt = (v, m, s) => {
  const r = Math.hypot(v[0], v[2]), w = v[1] > ALT.J[3][1] ? sm(r, 0.13, 0.24) : sm(r, 0.17, 0.27), k = m.kopf(v[1]), q = [m.x(v[0]), k + (m.weit(v[1]) - k) * w, m.z(v[2])]; if (!s) return q;
  const a = ALT.J[s > 0 ? 3 : 5], b = m.J[s > 0 ? 3 : 5], l = len(sub(v, a)) / (ALT.LU + ALT.HAND), d = sub(q, b), n = len(d); return n < 1e-4 ? q : add(b, sc(d, 1 + (l * m.lang / n - 1) * sm(l, 0.55, 0.80)));
};
export function zieh(p, m) {
  if (!m) return p; const A = rumpf(p, ALT.J), reit = sm(p.pel[1], 0.10, 0.24), alt = p.pel[1]; // reit: 1 im Sattel, dort haengen die Beine lang am Pferd
  p.pel = [p.pel[0] * m.bein, m.becken(m.px + p.pel[1]) - m.py, p.pel[2] * m.bein]; const N = rumpf(p, m.J);
  // Ziele im Modellraum gehen ueber den Rumpf; was auf dem Boden steht (Stange, Kiste), bleibt auf dem Boden
  const ziel = (v, s) => { if (!v) return v; if (!v[3]) return [...punkt(v, m, s), ...v.slice(3)]; if (v[1] < 0.15) return [m.x(v[0]), v[1], m.z(v[2]), 1]; return [...N.a(punkt(A.e(v.slice(0, 3)), m, s)), 1]; };
  p.hL = ziel(p.hL, 1); p.hR = ziel(p.hR, -1);
  for (const [k, s] of [['fL', 1], ['fR', -1]]) {
    const f = p[k], q = f.slice(); if (f[5]) { q[0] = s * (m.hx + (s * f[0] - m.ax) * m.bein); q[1] = m.hy + (f[1] - m.ay) * (m.bein + 0.34 * reit); q[2] = f[2] * m.bein; } else { q[0] = m.fuss(f[0], s); q[1] = m.hoch(f[1]); if (reit) q[1] += (p.pel[1] + m.hy + (f[1] - alt - m.ay) * (m.bein + 0.34) - q[1]) * reit; q[2] = f[2] * m.bein; } p[k] = q;
  }
  for (const k of ['tr', 'tl', 'x1', 'x2', 'x3']) {
    const t = p[k]; if (!t) continue; const q = { ...t }; if (t.b != null && t.p) q.p = punkt(t.p, m, 0);
    // frei gefuehrte Waffe: umgerechnet wird die Fuehrhand, der Schaft folgt ihr
    if (t.at) { const s = k === 'tl' ? 1 : -1, g = k === 'tr' ? (t.gR === null ? t.gL : t.gR || 0) : k === 'tl' ? t.gL : null; if (g == null || t.at[3] && t.at[1] < 0.15) q.at = ziel(t.at, 0); else { const Ro = t.m ? eul(t.r) : mul(A.R, eul(t.r)), y = [Ro[1], Ro[4], Ro[7]], h = add(t.at[3] ? t.at.slice(0, 3) : A.a(t.at), sc(y, g)), z = N.a(punkt(A.e(h), m, t.gR === null ? 1 : s)); q.at = [...sub(z, sc(y, g)), 1]; } }
    p[k] = q;
  }
  return p;
}
