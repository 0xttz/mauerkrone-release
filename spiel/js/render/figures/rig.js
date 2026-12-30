// Knochengeruest der Menschen, kleine Matrizenrechnung und Haltungsloeser (Vorwaerts- und Zweiknochen-Rueckwaertskinematik).
// Modellraum: y oben, Figur schaut nach +z, ihre LINKE Seite liegt bei +x. Masse in Kacheln, Gesamthoehe 0,95.
// Alle Texturzeilen haben NB Knochen zu je 3 Texeln (3x4-Matrix Ruheraum -> Modellraum).
// Waffen: WP und WH in der rechten Hand, WL links (Bogen, Laute), WS links (Schild), WN Sehnenmitte, WA Pfeil. In unbewaffneten Bewegungen (p.arm = 0) sind sie
// weggesteckt: WP schraeg ueber dem Ruecken, WH an der linken Huefte, WL hinter dem Koecher, WS flach auf dem Ruecken, WN in Ruhelage, WA unsichtbar.
// Knochennummern, Ruhelage und Gliedlaengen stehen in gelenke.js.
// Rumpf: PEL > TOR (Taille) > BRU (Brustkorb) > NEK > HEAD. p.tor dreht den Brustkorb um die Taille, p.bru legt eine Kruemmung im Ruecken darauf. Alle Ziele „im Rumpfraum“ haengen am Brustkorb.
// Arme: BRU > CLL/CLR (Schluesselbein, folgt von selbst dem Handziel) > UAL/UAR > FAL/FAR > HAL/HAR (Handgelenk, richtet die Faust nach dem Schaft).
// RIG.fein = 0: Netze, die noch an TOR und FAL haengen, bleiben heil (Taille = Brustkorb, die Faust sitzt gerade am Unterarm). RIG.fein = 1: Taille dreht nur RIG.taille des Weges mit,
// das Handgelenk knickt wirklich. Dann muessen alte Netze ueber umhaengen() laufen (Haken in figures.js), neue Netze nach gelenke.js brauchen nichts.
import { NB, B, J, LEN } from './gelenke.js';
import { punkt } from './umrechnen.js';
import { vorn as rockVorn, hinten as rockHinten, seite as rockSeite, saum as rockSaum, mischt as rockMischt } from './rock.js';
export { NB, B, J };
const O = [0, 0, 0];
export const HAND = LEN.FORE + LEN.FAUST;       // Abstand Ellbogen -> Faustmitte
const LU = LEN.UPPER, LT = LEN.THIGH, LS = LEN.SHANK, FAUST = LEN.FAUST;
export const RIG = { fein: 0, taille: 0.45 };

// ---------- 3x3-Matrizen (zeilenweise) und Vektoren ----------
export const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const mul = (a, b) => [a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8], a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8], a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8]];
export const app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const inv = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]; // Drehmatrix: transponiert = invers
export const Rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
export const Ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
export const Rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
// Neigung (vor), Drehung (nach links), Rollen (nach rechts), Drall um die eigene Laengsachse
export const eul = r => { const m = mul(Ry(r[1] || 0), mul(Rx(r[0] || 0), Rz(r[2] || 0))); return r[3] ? mul(m, Ry(r[3])) : m; };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], sc = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cols = (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
const mixV = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
const ortho = m => { const y = norm([m[1], m[4], m[7]]), x = norm(cross(y, [m[2], m[5], m[8]])); return cols(x, y, cross(x, y)); };
export const mixR = (a, b, t) => ortho(a.map((v, i) => v + (b[i] - v) * t));

// Zweiknochen-Kette von a nach t. pole = Richtung, in die Ellbogen/Knie zeigt. s = +1 Arm, -1 Bein (Scharnierrichtung)
export function ik2(a, t, l1, l2, pole, s) {
  let d = sub(t, a), L = len(d); const mx = (l1 + l2) * 0.9995, mn = Math.abs(l1 - l2) + 0.004; const u = L > 1e-6 ? sc(d, 1 / L) : [0, -1, 0]; L = cl(L, mn, mx);
  const c = cl((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), si = Math.sqrt(1 - c * c); let n = sub(pole, sc(u, dot(pole, u))); n = len(n) > 1e-4 ? norm(n) : norm(cross(u, [1, 0, 0]));
  const k = add(a, add(sc(u, l1 * c), sc(n, l1 * si))), e = add(a, sc(u, L)), u1 = norm(sub(k, a)), u2 = norm(sub(e, k)), h = sc(norm(cross(u, n)), s), y1 = sc(u1, -1), y2 = sc(u2, -1);
  return { R1: cols(h, y1, cross(h, y1)), R2: cols(h, y2, cross(h, y2)), k, e };
}

// ---------- Haltung ----------
// Leere Grundhaltung. Winkel im Bogenmass. Zielpunkte [x,y,z,m]: m = 1 Modellraum, sonst Rumpfraum (Ruhekoordinaten, die sich mit dem Rumpf bewegen).
export const pose = () => ({
  pel: [0, 0, 0], pelR: [0, 0, 0], tor: [0, 0, 0], head: [0, 0, 0],
  aL: [0.05, 0.12, 0.15, 0.28], aR: [0.05, 0.12, 0.15, 0.28],  // Schwung vor, abspreizen, eindrehen, Ellbogen beugen
  hL: null, hR: null, eL: [0.55, -0.6, -0.55], eR: [-0.55, -0.6, -0.55], // Handziele und Ellbogenrichtung
  fL: [0.07, 0.052, 0.005, 0, 0.22], fR: [-0.07, 0.052, -0.005, 0, -0.22], kL: [0.25, 0, 1], kR: [-0.25, 0, 1], // Knoechelziel (Modellraum), Neigung, Drehung
  // Werkzeuge: r = Ausrichtung (Neigung, Drehung, Rollen; y-Achse = Schaft), m = 1 Modellraum, at = freier Ort (sonst in der Hand),
  // gR/gL = Griffstelle der rechten/linken Hand auf dem Schaft, on = 0 blendet aus, b = Knochen, an dem es haengt (Ruecken)
  tr: null, tl: null, x1: null, x2: null, x3: null,
  // Freiwillig: bru, nek = [Neigung, Drehung, Rollen] zusaetzlich zu tor und halbem Kopf; cL, cR = [heben, vor] zusaetzlich zum Schluesselbein, das dem Arm folgt; wL, wR = [beugen, seitlich, drehen] statt der Hand, die dem Schaft folgt
  // hnd = Lage der Last vor dem Bauch im Modellraum, sonst folgt sie dem Rumpf
  // stab = { at, r }: Was sonst ueber dem Ruecken haengt, steht so lange im Modellraum (Hirtenstab)
  bru: null, nek: null, stab: null, cL: null, cR: null, wL: null, wR: null, hnd: null,
  cape: [0.10, 0, 0.06], skirt: 0.92, robe: 0.5, haengt: 0, falte: 0, lie: 0, arm: 0, // haengt = 1: Der Rock liegt vorn auf den Schenkeln und faellt hinten senkrecht, auch beim Buecken und in der Hocke (rock.js). falte = 1: im Sitzen liegt er vorn auf den Schenkeln und endet am Knie, statt steif darueber hinauszustehen.
});
const G = Rx(Math.PI / 2);                     // Stab in der Faust: Schaft zeigt bei haengendem Arm nach vorn
// Ruhelage der weggesteckten Waffen am Rumpf. Bogen- und Armbrustsehne treffen sich in WN
const STOW = [[B.WP, Rz(0.75), [0.126, 0.482, -0.135]], [B.WH, mul(Rz(0.085), Rx(Math.PI + 0.32)), [0.120, 0.470, 0.012]], [B.WL, mul(Rz(0.35), Ry(Math.PI)), [0.02, 0.595, -0.150]], [B.WN, mul(Rz(0.35), Ry(Math.PI)), [0.02, 0.595, -0.088]], [B.WS, mul(Rz(0.35), Ry(Math.PI)), [0.015, 0.600, -0.076]]].map(([b, r, t]) => [b, r, punkt(B.TOR, t)]);
const weich = (x, a, b) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Schluesselbein: hebt und schiebt die Schulter, wenn der Arm weit ausgreift. h = Handziel im Brustraum oder null, a = freier Arm
function schulter(h, a, z, S) {
  let u = 0, v = 0; if (h) { const d = sub(h, S), l = len(d) || 1, g = weich(l / (LU + HAND), 0.6, 1); u = 0.5 * Math.asin(cl(d[1] / l, -1, 1)) * g; v = 0.4 * d[2] / l * g; } else { u = 0.25 * Math.max(0, a[1] - 0.9); v = 0.2 * a[0]; }
  return [cl(u, -0.10, 0.45) + (z ? z[0] : 0), cl(v, -0.25, 0.35) + (z ? z[1] || 0 : 0)];
}
// Hand am Schaft s: der Unterarm dreht sich, bis der Daumen am Schaft liegt, den Rest knickt das Handgelenk. Rueckgabe [Drehung um die Laengsachse, Knick]
function griff(R2, s) { // Zeigt der Schaft nach hinten, liegt die Hand andersherum am Schaft: g fuehrt stetig hinueber, damit sie mitten im Hieb nicht umspringt. Was am Arm entlang haengt (Eimer), knickt nicht
  const q = app(inv(R2), s), t = Math.atan2(q[0], q[2]), g = weich(Math.abs(t), 1.45, 2.45), w = weich(Math.hypot(q[0], q[2]), 0.05, 0.30);
  return [(cl(t, -1.3, 1.3) * (1 - g) + (t - Math.sign(t) * Math.PI) * g) * w, cl(-Math.asin(cl((1 - 2 * g) * q[1], -1, 1)), -0.45, 0.45) * (1 - weich(Math.abs(q[1]), 0.75, 0.95))];
}

// Loest eine Haltung in Knochenmatrizen auf: Rueckgabe Float32Array(NB*12), zeilenweise 3x4
export function solve(p, out = new Float32Array(NB * 12), o0 = 0) {
  const put = (b, R, t, s = 1) => { const j = J[b] || O, q = app(R, j), k = o0 + b * 12; for (let i = 0; i < 3; i++) { out[k + i * 4] = R[i * 3] * s; out[k + i * 4 + 1] = R[i * 3 + 1] * s; out[k + i * 4 + 2] = R[i * 3 + 2] * s; out[k + i * 4 + 3] = t[i] - q[i] * s; } };
  for (let i = 0; i < NB * 12; i++) out[o0 + i] = 0;
  const Rp = eul(p.pelR), tp = add(J[B.PEL], p.pel); put(B.PEL, Rp, tp);
  const Rt = mul(Rp, eul(p.tor)), tt = add(tp, app(Rp, sub(J[B.TOR], J[B.PEL]))), Rb = p.bru ? mul(Rt, eul(p.bru)) : Rt, tb = add(tt, app(Rt, sub(J[B.BRU], J[B.TOR]))); put(B.BRU, Rb, tb); // Brustkorb
  const inT = v => add(tb, app(Rb, sub(v, J[B.BRU]))), pt = v => v[3] ? [v[0], v[1], v[2]] : inT(v), fr = (r, m) => m ? eul(r) : mul(Rb, eul(r)), fein = RIG.fein;
  if (fein) put(B.TOR, mixR(Rp, Rb, RIG.taille), tt); else put(B.TOR, Rb, inT(J[B.TOR]));
  const Rh = mul(Rb, eul(p.head)), Rn = p.nek ? mul(mixR(Rb, Rh, 0.5), eul(p.nek)) : mixR(Rb, Rh, 0.5), tn = inT(J[B.NEK]), th = add(tn, app(Rn, sub(J[B.HEAD], J[B.NEK]))); put(B.NEK, Rn, tn); put(B.HEAD, Rh, th);
  // freies Werkzeug bestimmt die Handziele
  let hR = p.hR && pt(p.hR), hL = p.hL && pt(p.hL), TR = null, TL = null; const y = R => [R[1], R[4], R[7]];
  if (p.tr && p.tr.at) { const R = fr(p.tr.r, p.tr.m), t = pt(p.tr.at); TR = [R, t]; if (p.tr.gR !== null) hR = add(t, sc(y(R), p.tr.gR || 0)); if (p.tr.gL != null) hL = add(t, sc(y(R), p.tr.gL)); }
  if (p.tl && p.tl.at) { const R = fr(p.tl.r, p.tl.m), t = pt(p.tl.at); TL = [R, t]; if (p.tl.gL != null) hL = add(t, sc(y(R), p.tl.gL)); }
  const imB = v => add(J[B.BRU], app(inv(Rb), sub(v, tb)));
  // q = Werkzeug in dieser Hand (Schaftrichtung als Vektor), w = Vorgabe fuers Handgelenk
  const arm = (s, U, F, a, h, pole, schaft, w) => {
    const C = s > 0 ? B.CLL : B.CLR, H = s > 0 ? B.HAL : B.HAR, [hb, vo] = schulter(h && imB(h), a, s > 0 ? p.cL : p.cR, J[U]), Rc = mul(Rb, mul(Rz(s * hb), Ry(-s * vo))), tc = inT(J[C]), S = add(tc, app(Rc, sub(J[U], J[C]))); put(C, Rc, tc);
    let R1, R2, e, k, tw = 0, kn = 0, Rq;
    if (h) {
      const pol = app(Rb, pole), r0 = ik2(S, h, LU, HAND, pol, 1); let r = r0, g = 1; const dreh = () => { if (w) return mul(mul(r.R2, Ry(w[2] || 0)), mul(Rx(-(w[0] || 0) * g), Rz((w[1] || 0) * g))); [tw, kn] = schaft ? griff(r.R2, schaft) : [0, 0]; return mul(r.R2, mul(Ry(tw), Rx(fein ? kn * g : 0))); };
      Rq = dreh(); e = r.e; if (fein && (kn || w)) for (; g > 0.2; g -= 0.35) { // reicht der Arm mit geknickter Hand nicht hin, wird sie gerader
        r = r0; Rq = dreh(); for (let i = 0; i < 2; i++) { r = ik2(S, add(h, app(Rq, [0, FAUST, 0])), LU, LEN.FORE, pol, 1); Rq = dreh(); } e = add(r.e, app(Rq, [0, -FAUST, 0])); if (len(sub(e, h)) < 0.004 + len(sub(r0.e, h))) break; r = r0; e = r.e; Rq = mul(r.R2, Ry(tw)); }
      R1 = r.R1; R2 = r.R2; k = r.k;
    } else { R1 = mul(Rb, mul(Rz(s * a[1]), mul(Rx(-a[0]), Ry(-s * a[2])))); R2 = mul(R1, Rx(-a[3])); k = add(S, app(R1, sub(J[F], J[U]))); if (w) Rq = mul(mul(R2, Ry(w[2] || 0)), mul(Rx(-(w[0] || 0)), Rz(w[1] || 0))); else { if (schaft) [tw, kn] = griff(R2, schaft); Rq = mul(R2, mul(Ry(tw), Rx(fein ? kn : 0))); } e = fein ? add(add(k, app(R2, [0, -LEN.FORE, 0])), app(Rq, [0, -FAUST, 0])) : add(k, app(R2, [0, -HAND, 0])); }
    put(U, R1, S); put(F, tw && fein ? mul(R2, Ry(tw * 0.4)) : R2, k); put(H, Rq, add(k, app(R2, [0, -LEN.FORE, 0]))); return { R: R2, e };
  };
  // Schaftrichtung je Hand, soweit sie vor dem Arm feststeht (sonst haengt das Werkzeug am Unterarm und die Hand steht gerade)
  const sR = TR && p.tr.gR !== null ? y(TR[0]) : p.tr && !p.tr.at && p.tr.b == null && p.tr.r ? y(fr(p.tr.r, p.tr.m)) : null, sL = TR && p.tr.gL != null ? y(TR[0]) : TL && p.tl.gL != null ? y(TL[0]) : p.tl && !p.tl.at && p.tl.b == null && p.tl.r && p.tl.gR != null ? y(fr(p.tl.r, p.tl.m)) : null;
  const L = arm(1, B.UAL, B.FAL, p.aL, hL, p.eL, sL, p.wL); let R = null;
  const hold = (h, q) => { const r = q.r ? fr(q.r, q.m) : mul(h.R, mul(G, eul(q.g || O))); return [r, sub(h.e, sc(y(r), q.gR || 0))]; };
  if (p.tr && !p.tr.at && p.tr.b == null) { // Werkzeug in der rechten Hand; greift die linke mit zu, wird sie nachgefuehrt
    R = arm(-1, B.UAR, B.FAR, p.aR, hR, p.eR, sR, p.wR); TR = hold(R, p.tr); if (p.tr.gL != null) { const g = arm(1, B.UAL, B.FAL, p.aL, add(TR[1], sc(y(TR[0]), p.tr.gL)), p.eL, y(TR[0]), p.wL); L.R = g.R; L.e = g.e; }
  } else R = arm(-1, B.UAR, B.FAR, p.aR, hR, p.eR, sR, p.wR);
  if (p.tl && !p.tl.at && p.tl.b == null) TL = hold(L, p.tl);
  const mount = q => q.b === B.TOR || q.b === B.BRU ? [mul(Rb, eul(q.r || O)), inT(q.p)] : q.b === B.PEL ? [mul(Rp, eul(q.r || O)), add(tp, app(Rp, sub(q.p, J[B.PEL])))] : q.b === B.HEAD ? [mul(Rh, eul(q.r || O)), add(th, app(Rh, sub(q.p, J[B.HEAD])))] : [eul(q.r || O), q.p];
  for (const [b, q, T] of [[B.TR, p.tr, TR], [B.TL, p.tl, TL]]) if (q && q.on !== 0) { const t = q.b != null ? mount(q) : T; put(b, t[0], t[1], q.s ?? 1); }
  for (const [b, q] of [[B.X1, p.x1], [B.X2, p.x2], [B.X3, p.x3]]) if (q) {
    let t; if (q.h) { const h = q.h === 'L' ? L : R; t = [q.r ? fr(q.r, q.m) : mul(h.R, G), h.e]; } else if (q.of) { const T = q.of === 'R' ? TR : TL; t = T && [mul(T[0], eul(q.r || O)), add(T[1], app(T[0], q.p || O))]; } else if (q.b != null) t = mount(q); else t = [fr(q.r || O, q.m), pt(q.at)];
    if (t) put(b, t[0], t[1], q.s ?? 1);
  }
  { const c = mixV(L.e, R.e, 0.5), f = p.hnd ? eul(p.hnd) : mul(Rb, Rx((p.tor[0] + p.pelR[0]) * -0.6)); put(B.HND, f, c); }
  if (p.arm) for (const [a, b] of [[B.TR, B.WP], [B.TR, B.WH], [B.TL, B.WL], [B.TL, B.WS], [B.X1, B.WN], [B.X2, B.WA]]) out.copyWithin(o0 + b * 12, o0 + a * 12, o0 + a * 12 + 12);
  else for (const [b, r, t] of STOW) if (p.stab && b === B.WP) put(b, eul(p.stab.r), p.stab.at); else put(b, mul(Rb, r), inT(t));
  // Beine
  const leg = (s, T, S, F, f, k) => {
    const H = add(tp, app(Rp, sub(J[T], J[B.PEL]))), g = f[5] ? add(tp, app(Rp, sub([f[0], f[1], f[2]], J[B.PEL]))) : [f[0], f[1], f[2]], r = ik2(H, g, LT, LS, f[5] ? app(Rp, k) : k, -1); // f[5]: Ziel im Beckenraum
    put(T, r.R1, H); put(S, r.R2, r.k); let Rf = eul([f[3] || 0, f[4] || 0, 0]); if (f[5]) Rf = mul(Rp, Rf); put(F, Rf, r.e);
    const a = app(inv(Rp), sc(y(r.R1), -1)); return { ...r, h: H, f: Math.atan2(a[2], -a[1]), o: s * Math.atan2(a[0], Math.max(0.35, -a[1])) };
  };
  const l = leg(1, B.THL, B.SHL, B.FTL, p.fL, p.kL), r = leg(-1, B.THR, B.SHR, B.FTR, p.fR, p.kR);
  // Rockecken folgen den Oberschenkeln, bleiben aber immer aussen um die Beine; der untere Saum haengt halb am Unterschenkel. Wer arbeitet (haengt), bekommt ihn aus rock.js: vorn auf den Schenkeln, hinten senkrecht
  const piv = add(tp, app(Rp, sub(J[B.SFL], J[B.PEL]))), k = p.skirt, flach = 1 - (Rp[5] < 0 ? 0.58 : 0.12) * cl(p.lie || 0, 0, 1), wd = 0.45 * Math.abs(l.f - r.f), hg = p.haengt || 0, Yb = Ry(p.pelR[1] || 0), back = [], ecken = [];
  const corner = (b, s, me, other, hin) => {
    const f = hin ? Math.min(me.f * k, other.f * 0.5 * k, 0.10) : Math.max(me.f * k, other.f * 0.5 * k, -0.06), x = f + (hin && p.pelR[0] > 0.2 ? -0.2 : 0);
    const q = mul(Rp, mul(Rz(s * (0.55 * Math.max(0, me.o) - 0.03 * wd)), Rx(-x))), v = hin ? 0 : p.falte * weich(x, 0.7, 1.4); let L = { R: flach < 1 ? mul([1, 0, 0, 0, flach, 0, 0, 0, 1], q) : v > 0 ? mul(q, [1, 0, 0, 0, 1 - 0.22 * v, 0, 0, 0, 1 - 0.50 * v]) : q, t: piv }; // wer auf dem Bauch liegt, dessen Rock faellt auf die Beine. Auf dem Ruecken halten ihn die Knie hoch
    if (hg) { const n = hin ? rockHinten(s, Rp, piv, Yb, [l, r], me) : rockVorn(s, Rp, piv, me); L = rockMischt(L, n, hin ? hg : hg * weich(me.f, 0.25, 0.8)); if (hin) back.push(add(L.t, app(L.R, [0, -0.25, -0.11]))); } return L;
  };
  for (const [v, h, s, me, other] of [[B.SFL, B.SBL, 1, l, r], [B.SFR, B.SBR, -1, r, l]]) { const V = corner(v, s, me, other, false), H = corner(h, s, me, other, true); if (hg > 0.5) rockSeite(s, V, H, Yb, me); put(v, V.R, V.t); put(h, H.R, H.t); ecken.push(V, H); }
  // Schwingt der Unterschenkel nach hinten, liegt der Stoff auf der Wade und geht fast ganz mit, sonst steht das Bein hinten aus dem Gewand
  for (const [b, q, s] of [[B.RBL, l, 1], [B.RBR, r, -1]]) { const alt = { R: mixR(mul(Yb, ID), q.R2, Math.max(p.robe, p.robe + (0.95 - p.robe) * weich(q.R2[7], 0.15, 0.6))), t: q.k }, L = hg ? rockMischt(alt, rockSaum(s, piv, Yb, q, [l, r], back[s > 0 ? 0 : 1], J[b][1], ...ecken.slice(s > 0 ? 0 : 2)), hg * weich(q.f, 0.25, 0.8)) : alt; put(b, L.R, L.t); }
  // Umhang haengt an den Schultern, liegt beim Vorbeugen auf dem Ruecken auf und faellt ab der Huefte senkrecht
  const lean = p.tor[0] + p.pelR[0], c1 = mul(Rb, mul(Rz(p.cape[1]), Rx(p.lie ? 0 : Math.max(p.cape[0], -lean + p.cape[0])))), q1 = inT(J[B.CP1]); put(B.CP1, c1, q1);
  put(B.CP2, mul(c1, mul(Rz(p.cape[1] * 0.6), Rx(p.cape[2] - (p.lie ? 0 : 0.85 * Math.max(0, lean - 0.18))))), add(q1, app(c1, sub(J[B.CP2], J[B.CP1]))));
  return out;
}

// Altes Netz an die neuen Knochen haengen (Haken fuer figures.js, zusammen mit RIG.fein = 1): was am Rumpf ueber der Taille sitzt, geht an den Brustkorb, die Faust an die Hand. Lasten und Waffen am Rumpf ebenso.
// f = Float32Array (Ort, Normale, uv: 8 je Ecke), u = Uint8Array (12 je Ecke, ab 4: Knochen 1, Knochen 2, Gewicht des zweiten)
export function umhaengen(f, u) {
  for (let i = 0, n = f.length / 8; i < n; i++) {
    const o = i * 12 + 4, y = f[i * 8 + 1]; for (let k = 0; k < 2; k++) { const b = u[o + k]; if (b === B.FAL && y < 0.446) u[o + k] = B.HAL; else if (b === B.FAR && y < 0.446) u[o + k] = B.HAR; }
    if (u[o] === B.TOR && (u[o + 1] === B.TOR || u[o + 2] < 2)) { const w = weich(y, 0.590, 0.700); if (w > 0.99) { u[o] = u[o + 1] = B.BRU; u[o + 2] = 0; } else { u[o + 1] = B.BRU; u[o + 2] = Math.round(w * 255); } } else for (let k = 0; k < 2; k++) if (u[o + k] === B.TOR && y > 0.655) u[o + k] = B.BRU;
  }
}

// ---------- Hilfen fuer Bewegungen ----------
export const S = x => Math.sin(x * Math.PI * 2), C = x => Math.cos(x * Math.PI * 2);
const EASE = { s: t => t * t * (3 - 2 * t), i: t => t * t * t, o: t => 1 - (1 - t) ** 3, l: t => t, b: t => { const s = 1.6; t -= 1; return t * t * ((s + 1) * t + s) + 1; } };
const lerpAny = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => typeof v === 'number' ? v + ((b[i] ?? 0) - v) * t : v);
// Schluesselbilder: K(u, 0, wert, zeit, wert, …). Zeit als [t, 'i'] = beschleunigt ankommen, 'o' = abbremsen, 'b' = ueberschwingen
export function K(u, ...a) {
  const T = i => Array.isArray(a[i]) ? a[i][0] : a[i]; if (u <= T(0)) return lerpAny(a[1], a[1], 0);
  for (let i = 2; i < a.length; i += 2) if (u <= T(i)) { const e = Array.isArray(a[i]) ? a[i][1] : 's'; return lerpAny(a[i - 1], a[i + 1], EASE[e]((u - T(i - 2)) / Math.max(1e-6, T(i) - T(i - 2)))); }
  return lerpAny(a[a.length - 1], a[a.length - 1], 0);
}
export const wrap = u => u - Math.floor(u);
