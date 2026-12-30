// Huftiere mit fuenf Gelenken je Bein: Loeser und Bewegungen fuer Pferd, Rind und Wild. Jede Art gibt nur ihre Masse (pferd.js, rind.js), gerechnet wird ueberall gleich. Reine Rechnung ohne three.js.
// Knochen: 0 bis 13, 18 und 19 wie bei allen Tieren (fauna.js). Neu 20 bis 33, dazu tragen 14 bis 17 (Fluegel, hier frei) die vier Hufe und 18 (Karren) beim Pferd das Zuegelende.
import { NB, mul, app, inv, eul, Rx, add, sub, sc, dot, cross, len, norm, cols, mixR, ik2, S, C, K, wrap } from './rig.js';
import { Q } from './fauna.js';

const PI = Math.PI, { sin, cos, max, min, abs, atan2, acos, sqrt, hypot } = Math, klemm = (x, a, b) => x < a ? a : x > b ? b : x, weich = (x, a = 0, b = 1) => { const t = klemm((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const P = { ...Q, ZUG: 18, HUL: 14, HUR: 15, HIL: 16, HIR: 17, F3L: 20, F4L: 21, F3R: 22, F4R: 23, H3L: 24, H4L: 25, H3R: 26, H4R: 27, NK2: 28, SCL: 29, SCR: 30, LEN: 31, TA3: 32, KIE: 33 };
export const BEIN = [ // vl, vr, hl, hr: Seite, vorn, Knochen von oben nach unten (der letzte ist der Huf)
  { s: 1, v: 1, b: [P.SCL, P.F1L, P.F2L, P.F3L, P.F4L, P.HUL] }, { s: -1, v: 1, b: [P.SCR, P.F1R, P.F2R, P.F3R, P.F4R, P.HUR] },
  { s: 1, v: 0, b: [P.H1L, P.H2L, P.H3L, P.H4L, P.HIL] }, { s: -1, v: 0, b: [P.H1R, P.H2R, P.H3R, P.H4R, P.HIR] }];
const X = [1, 0, 0], kreuz = (v, h) => { const y = sc(norm(v), -1), x = norm(sub(h, sc(y, dot(h, y)))); return cols(x, y, cross(x, y)); };
// ---------- Gemeinsamer Ruecken: Ross (GANG unten) und Reiter (clips.js) lesen dieselbe Kurve, Format wie ROSS in fauna.js ----------
export const RUECKEN = {
  idle: u => { const b = S(u * 2), r = 0.5 + 0.5 * C(u); return { x: 0.006 * r, y: -0.004 - 0.003 * b - 0.004 * r, z: 0, rot: [0, 0.008 * b, -0.022 * r] }; },
  hieb: u => ({ x: 0, y: 0.005 * S(u * 2) - 0.012 * sin(PI * u), z: 0.010 * sin(PI * u), rot: [-0.03 * sin(PI * u), 0, 0] }), // schlichter Hieb ohne Kampfstil
  step: u => ({ x: 0.007 * S(u + 0.06), y: -0.010 + 0.006 * C(u * 2 - 0.12), z: 0.004 * S(u * 2), rot: [0.012 * S(u * 2 + 0.05), 0.022 * S(u - 0.05), 0.026 * S(u + 0.04)] }),
  trot: u => ({ x: 0, y: -0.022 - 0.022 * C(u * 2 - 0.40), z: 0.005 * S(u * 2 - 0.10), rot: [0.014 * S(u * 2 + 0.10), 0.010 * S(u), 0.014 * S(u + 0.05)] }),
  run: u => ({ x: 0, y: -0.030 + 0.034 * C(u - 0.93), z: 0.016 * S(u - 0.10), rot: [0.085 * S(u - 0.33) + 0.012 * S(u * 2), 0.012 * S(u), 0.018 * S(u - 0.1)] }),
};

// Masse einer Art, alles im Modellraum, Blick nach +z, LINKE Seite bei +x:
//   VORN [Schulterblatt, Buggelenk, Ellbogen, Karpalgelenk, Fesselgelenk, Kronrand], HINTEN [Huefte, Knie, Sprunggelenk, Fesselgelenk, Kronrand] je [y, z] · XV, XH Abstand der Beine von der Mitte · HUF Hufmitte am Boden, Abstand zu Zehenspitze und Trachten
//   punkte Gelenke auf der Mittellinie · FOLGE Gangarten · MAUL Lippen in Ruhe · LIEGT Hufe des toten Tiers · FLANKE [Rumpfmitte bis Flanke, Zuschlag bis Bauch] · g Groesse gegen das Pferd · wiegen Ruecken gegen das Pferd · schweif hebt den Schwanz im Lauf · BUECK beim Weiden Rumpf neigen, Rumpf senken, Brust beugen, Kopf anwinkeln · TRITT so weit rutschen die Hinterhufe im Sturz unter den Bauch, links und rechts · LOSE Zuegel · eigen(Baukasten) eigene Bewegungen
export function huftier(M) {
  const { VORN, HINTEN, XV, XH, HUF, FOLGE, MAUL, LIEGT, FLANKE, LOSE = null, g = 1, wiegen = 1, schweif = 1, BUECK = [0.035, 0.014, 0.05, 0.55], TRITT = [0.27, 0.36] } = M;
  const J = Array.from({ length: NB }, () => [0, 0, 0]); Object.assign(J, { [P.RAD]: null }, M.punkte); for (const { s, v, b } of BEIN) (v ? VORN : HINTEN).forEach(([y, z], i) => { J[b[i]] = [s * (v ? XV : XH), y, z]; });
  const STAND = BEIN.map(b => [b.s * (b.v ? XV : XH), 0, b.v ? HUF.v : HUF.h]);
  const rk = Object.fromEntries(Object.entries(RUECKEN).map(([a, f]) => [a, g === 1 && wiegen === 1 ? f : u => { const q = f(u); return { x: q.x * g * wiegen, y: q.y * g * wiegen, z: q.z * g * wiegen, rot: q.rot.map(v => v * wiegen) }; }]));

  // ---------- Loeser ----------
  // Knochenrichtung v (Gelenk zum naechsten Gelenk) und Scharnierachse h ergeben ein Achsenkreuz; Drehung = Kreuz jetzt mal Kreuz in Ruhe zurueck
  const yz = (a, b) => hypot(b[0] - a[0], b[1] - a[1]), L = { ober: yz(VORN[1], VORN[2]), unter: yz(VORN[2], VORN[3]), roehre: yz(VORN[3], VORN[4]), schenkel: yz(HINTEN[0], HINTEN[1]), tibia: yz(HINTEN[1], HINTEN[2]), mittel: yz(HINTEN[2], HINTEN[3]) };
  const knick = (a, b, c) => { const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]]; return acos((u[0] * v[0] + u[1] * v[1]) / (hypot(...u) * hypot(...v))); };
  const KARPW = 1.15, KARPM = 1.64; // Karpalbeugung: ab hier weich gebremst, hoechstens so weit (94 Grad)
  const KARP0 = PI - knick(VORN[2], VORN[3], VORN[4]), KNIE0 = knick(HINTEN[0], HINTEN[1], HINTEN[2]), SPRUNG0 = knick(HINTEN[1], HINTEN[2], HINTEN[3]), VR = yz(VORN[1], VORN[4]), W0 = atan2(VORN[4][1] - VORN[0][1], VORN[0][0] - VORN[4][0]);
  const seite = (a, b, w) => sqrt(a * a + b * b - 2 * a * b * cos(w));
  // Hinterbein: Knie und Sprunggelenk beugen gemeinsam (Spannsaegenkonstruktion). t = 0 Ruhe, positiv gestreckt. Abstand Huefte zu Fesselgelenk
  const hinten = t => { const k = klemm(KNIE0 + 1.15 * t, 0.42, 2.62), h = klemm(SPRUNG0 + t, 0.50, 2.98), a = seite(L.schenkel, L.tibia, k), w = acos(klemm((a * a + L.tibia ** 2 - L.schenkel ** 2) / (2 * a * L.tibia), -1, 1)), g = h + w; return { a, g, d: seite(a, L.mittel, g) }; };
  const HMAX = hinten(0.62).d;
  // Leere Haltung. legs je Huf [x, y, z, Neigung (Zehe nach unten), Beugung vorn dazu, haengt am Rumpf 0..1, Fessel dazu, Drehung, eingeklappt 0..1 (hebt die Grenze der Karpalbeugung auf, nur im Liegen)], pole je Bein Richtung, in die Karpalgelenk und Knie zeigen (Rumpfraum, sonst nach vorn), zug 0 Hand .. 1 Zuegel liegt auf dem Widerrist: Hufmitte an der Sohle im Modellraum. Ohne Neigung hebt ein angehobener Huf die Trachten von selbst
  const leer = d => ({ x: 0, y: 0, z: 0, rot: [0, 0, 0], flex: 0, lende: 0, neck: [0, 0, 0], head: [0, 0, 0], drop: 0, reach: 1, legs: d.feet.map(f => [...f]), pole: [null, null, null, null], tail: [0, 0, 0], zug: 0, kiefer: 0 });
  function loese(d, p, out, o0 = 0) {
    for (let i = 0; i < NB * 12; i++) out[o0 + i] = 0;
    const put = (b, R, t) => { const q = app(R, J[b]), k = o0 + b * 12; for (let i = 0; i < 3; i++) { out[k + i * 4] = R[i * 3]; out[k + i * 4 + 1] = R[i * 3 + 1]; out[k + i * 4 + 2] = R[i * 3 + 2]; out[k + i * 4 + 3] = t[i] - q[i]; } };
    const Rb = eul(p.rot), tb = add(J[P.BOD], [p.x, p.y, p.z]), in_ = (R, t, a) => v => add(t, app(R, sub(v, J[a]))), inB = in_(Rb, tb, P.BOD); put(P.BOD, Rb, tb);
    if (LOSE) { const M = LOSE.map((r, i) => r.map((v, j) => (i === j) + (v - (i === j)) * p.zug)), R = mul(Rb, [...M[0].slice(0, 3), ...M[1].slice(0, 3), ...M[2].slice(0, 3)]); put(P.ZUG, R, inB(M.map(r => dot(r, J[P.ZUG]) + r[3]))); }
    const Rc = mul(Rb, Rx(p.flex)), tc = inB(J[P.CHE]), inC = in_(Rc, tc, P.CHE); put(P.CHE, Rc, tc);
    const Rl = mul(Rb, Rx(-p.lende)), tl = inB(J[P.LEN]), inL = in_(Rl, tl, P.LEN); put(P.LEN, Rl, tl);
    // Hals in zwei Haelften, der Kopf geht nur zum Teil mit
    const n = p.neck, R1 = mul(Rc, eul([n[0] * 0.62, n[1] * 0.5, n[2] * 0.5])), t1 = inC(J[P.NEK]), R2 = mul(Rc, eul([n[0] * 1.30, n[1], n[2]])), t2 = in_(R1, t1, P.NEK)(J[P.NK2]), th = in_(R2, t2, P.NK2)(J[P.HED]), Rh = mul(mul(Rc, eul([n[0] * (d.level ?? 0.45), n[1], n[2]])), eul(p.head));
    put(P.NEK, R1, t1); put(P.NK2, R2, t2); put(P.HED, Rh, th); put(P.KIE, mul(Rh, Rx(p.kiefer)), in_(Rh, th, P.HED)(J[P.KIE]));
    BEIN.forEach(({ s, v, b }, i) => {
      const T = p.legs[i], G = STAND[i], hu = b[b.length - 1], fe = b[b.length - 2], lift = max(0, T[1]), am = T[5] || 0, ne = T[3] ?? min(1.15, lift * 9) * (1 - 0.5 * am), Rw = eul([ne, T[7] || 0, 0]), Rf = am ? mixR(Rw, mul(Rb, Rx(ne)), am) : Rw;
      const kr = add([T[0], T[1], T[2]], app(Rf, sub(J[hu], G))), fs = T[6] ?? 0, Rp = mul(Rf, Rx(fs - ne * 0.18)), F = add(kr, app(Rp, sub(J[fe], J[hu]))), RB = v ? Rc : Rl, inR = v ? inC : inL, po = p.pole[i], vor = norm(app(RB, po || [0, 0, 1]));
      put(hu, Rf, kr); put(fe, Rp, F);
      let hx = app(RB, X); const setz = (k, a, e) => put(b[k], mul(kreuz(sub(e, a), hx), inv(kreuz(sub(J[b[k + 1]], J[b[k]]), X))), a);
      if (v) { // Schulterblatt schwingt mit, dann Zweiknochenkette Buggelenk → Ellbogen → Fesselgelenk; das Karpalgelenk knickt mit, je naeher der Huf am Rumpf ist
        const P0 = inC(J[b[0]]), r = app(inv(Rc), sub(F, P0)), w = atan2(r[2], -r[1]) - W0, Bug = q => add(P0, app(mul(Rc, Rx(q)), sub(J[b[1]], J[b[0]]))); let sg = w > 0 ? max(-0.16, -0.25 * w) : min(0.42, -0.50 * w), H = Bug(sg), D = len(sub(F, H)); const voll = (L.ober + L.unter + L.roehre) * 0.985;
        for (let k = 0; k < 24 && D > voll; k++) { sg += 0.025; H = Bug(sg); D = len(sub(F, H)); } // langt es nicht, senkt sich das Buggelenk
        const kurz = max(0, (VR - D) / VR), roh = max(0, KARP0 + 5.2 * max(0, kurz - 0.015) + (T[4] || 0)), ph = roh < KARPW ? roh : KARPW + ((T[8] || 0) * 1.25 + KARPM - KARPW) * (1 - Math.exp((KARPW - roh) / (KARPM - KARPW))), e = max(D / 0.985 - L.ober, seite(L.unter, L.roehre, PI - ph)), q = ik2(H, F, L.ober, e, sc(vor, -1), 1), E = q.k, u = norm(sub(q.e, E)), uh = norm(sub(F, H)), he = norm(cross(sub(vor, sc(uh, dot(vor, uh))), uh)), nn = cross(u, he), c = (L.unter ** 2 + e * e - L.roehre ** 2) / (2 * e), KN = add(E, add(sc(u, c), sc(nn, sqrt(max(0, L.unter ** 2 - c * c))))), RS = mul(Rc, Rx(sg)); if (po) hx = he; // he = Achse des ganzen Beins, damit der Knick beim Einklappen nicht umschlaegt
        put(b[0], RS, P0); setz(1, H, E); setz(2, E, KN); setz(3, KN, q.e);
      } else {
        const H = inL(J[b[0]]), D = len(sub(F, H)); let lo = -1.75, hi = 0.62; for (let k = 0; k < 22; k++) { const t = (lo + hi) / 2; if (hinten(t).d < D) lo = t; else hi = t; }
        const g = hinten((lo + hi) / 2), u = norm(sub(F, H)), nn = norm(sub(vor, sc(u, dot(vor, u)))), an = (r, w) => add(H, add(sc(u, r * cos(w)), sc(nn, r * sin(w)))); // w = Winkel vor der Linie Huefte → Fessel
        const wa = atan2(L.mittel * sin(g.g), g.a - L.mittel * cos(g.g)), wk = acos(klemm((L.schenkel ** 2 + g.a ** 2 - L.tibia ** 2) / (2 * L.schenkel * g.a), -1, 1)), KN = an(L.schenkel, wk - wa), SP = an(g.a, -wa);
        if (po) hx = norm(cross(nn, u)); setz(0, H, KN); setz(1, KN, SP); setz(2, SP, F);
      }
    });
    const T1 = mul(Rl, mul(eul([0, p.tail[1], 0]), Rx(p.tail[0]))), a1 = inL(J[P.TA1]), T2 = mul(T1, mul(eul([0, p.tail[1] * 0.6, 0]), Rx(p.tail[2] - 0.45 * p.tail[0]))), a2 = in_(T1, a1, P.TA1)(J[P.TA2]); put(P.TA1, T1, a1); put(P.TA2, T2, a2); put(P.TA3, mul(T2, mul(eul([0, p.tail[1] * 0.6, 0]), Rx(p.tail[2] * 1.2 - 0.30 * p.tail[0]))), in_(T2, a2, P.TA2)(J[P.TA3]));
    if (d.after) d.after(p, put); if (d.oz) for (let b = 0; b < NB; b++) out[o0 + b * 12 + 11] += d.oz; // Gespann: Karren haengt mit dran, Ursprung zwischen Tier und Wagen
  }

  // ---------- Hufbahn: im Standanteil steht der Stuetzpunkt weltfest (z = z0 - gait * u), erst die Sohle, zuletzt die Zehenspitze, ueber die der Huf abrollt ----------
  // Alle Wechsel (Aufsetzen, Sohle flach, Abrollen, Abheben) liegen genau auf gebackenen Bildern (n = 24), sonst rutscht der Huf zwischen zwei Bildern.
  // o: gait, st Standanteil, h Hubhoehe, vor Mitte der Bahn vor der Ruhelage, roll Neigung beim Abheben, kipp groesste Neigung im Schwung, beug Karpalbeugung dazu, auf Ende des Aufsetzens, ab Beginn des Abrollens (Anteile am Stand)
  function hufbahn(p, i, d, u, o) {
    u = wrap(u); const f = d.feet[i], { gait, st, h, vor = 0, roll = 0.55, kipp = 1.0, beug = 0, ab = 0.80, auf = 0.07, last = 0.16 } = o, z0 = gait * st / 2, e = HUF.zehe, uber = a => [e * sin(a), e * (1 - cos(a))]; // Kippen um die Zehe: Hufmitte steigt und rueckt vor
    const an = -0.10; let y, z, a, fs; // an = Trachten zuerst
    if (u < st) {
      const k = u / st; z = z0 - gait * u; if (k < auf) { const q = an * (1 - k / auf); a = q; y = -HUF.tracht * sin(-q); } else if (k < ab) { a = 0; y = 0; } else { a = roll * ((k - ab) / (1 - ab)) ** 1.6; const [b, c] = uber(a); y = b; z += c; }
      fs = -last * sin(PI * min(1, k / 0.94)) ** 0.8 + 0.10 * weich(k, 0.75, 1);
    } else {
      const k = (u - st) / (1 - st), [b, c] = uber(roll), za = -z0 + c, zb = z0, ya = b, yb = -HUF.tracht * sin(-an), m = -gait * (1 - st) * (o.zug ?? 0.45), k2 = k * k, k3 = k2 * k; // Hermite: laeuft am Anfang und Ende mit dem Boden mit
      z = (2 * k3 - 3 * k2 + 1) * za + (k3 - 2 * k2 + k) * m + (3 * k2 - 2 * k3) * zb + (k3 - k2) * m * 0.55; const q = k ** 0.82; y = ya * (1 - weich(k, 0, 0.5)) + yb * weich(k, 0.6, 1) + h * sin(PI * q) ** 1.25;
      a = K(k, 0, roll, [0.30, 'o'], kipp, 0.62, kipp * 0.52, 0.90, -0.12, 1, an); fs = K(k, 0, 0.10, 0.28, 0.55, 0.62, 0.30, 0.92, 0, 1, 0);
    }
    p.legs[i] = [f[0], f[1] + y, f[2] + vor + z, a, u < st ? 0 : beug * sin(PI * klemm(((u - st) / (1 - st)) * 1.18, 0, 1)) ** 1.2, 0, fs];
  }
  const gang = (p, u, d, F) => F.auf.forEach((a, i) => hufbahn(p, i, d, u - a, { gait: F.gait, st: F.st, ...(i < 2 ? F.v : F.h) })), ruecken = (p, q) => { p.x = q.x; p.y = q.y; p.z = q.z; p.rot = q.rot; };

  // ---------- Bewegungen, ersetzen die allgemeinen Fassungen in fauna.js ----------
  const GANG = {
    idle: d => ({ dur: d.war ? 6 : 5, n: d.war ? 36 : 20, f: (p, u) => { // dreht den Kopf, spielt mit den Ohren, ruht das rechte Hinterbein auf der Zehe aus
      const b = S(u * 2), r = 0.5 + 0.5 * C(u), blick = K(u, 0, 0, 0.14, 0, 0.26, 0.30, 0.44, 0.28, 0.58, -0.10, 0.78, -0.18, 0.95, 0, 1, 0); ruecken(p, rk.idle(u)); p.neck = [0.10 + 0.02 * b + 0.05 * S(u), blick, 0]; p.head = [0.10 + 0.03 * S(u * 2 + 0.2), blick * 0.35, 0]; p.tail = [0.03, 0.22 * K(u, 0, 0, 0.30, 0, 0.38, 1, 0.48, -0.9, 0.58, 0.4, 0.68, 0, 1, 0), 0.05 * b];
      p.legs[3] = [-XH, 0.021 * g * r, HUF.h + 0.028 * g * r, 0.62 * r, 0, 0, 0.15 * r]; p.legs[0][2] += 0.020 * g; p.legs[1][2] -= 0.012 * g; } }),
    walk: d => ({ gait: FOLGE.walk.gait, n: 24, v: d.v[0], f: (p, u) => { gang(p, u, d, FOLGE.walk); ruecken(p, rk.step(u)); p.lende = 0.035 * S(u * 2 + 0.12); p.neck = [0.20 + 0.075 * C(u * 2 - 0.24), 0.025 * S(u), 0]; p.head = [0.04 - 0.045 * C(u * 2 - 0.36), 0, 0]; p.tail = [0.05 + 0.03 * C(u * 2), 0.16 * S(u - 0.1), 0.05 * S(u * 2)]; } }),
    run: d => ({ gait: FOLGE.run.gait, n: 24, v: d.v[1], f: (p, u) => { gang(p, u, d, FOLGE.run); ruecken(p, rk.trot(u)); p.lende = 0.03 * S(u * 2 + 0.1); p.neck = [-0.02 + 0.030 * C(u * 2 - 0.30), 0, 0]; p.head = [0.10 - 0.02 * C(u * 2 - 0.4), 0, 0]; p.tail = [(0.42 + 0.08 * C(u * 2 - 0.2)) * schweif, 0.08 * S(u), 0.10 * S(u * 2)]; } }),
    gallop: d => ({ gait: FOLGE.gallop.gait, n: 24, v: d.v[2], f: (p, u) => { gang(p, u, d, FOLGE.gallop); ruecken(p, rk.run(u)); p.lende = 0.17 * C(u - 0.98) - 0.02; p.flex = -0.04 * S(u - 0.30); p.neck = [0.30 - 0.13 * S(u - 0.30), 0.01 * S(u), 0]; p.head = [0.02 + 0.07 * S(u - 0.36), 0, 0]; p.tail = [(0.72 + 0.12 * C(u - 0.1)) * schweif, 0.06 * S(u), 0.18 * S(u - 0.1)]; } }),
    eat: d => { // Maul im Gras: Hals so weit senken, bis die Lippen die Halme erreichen
      const tief = maulTief(d, 0.022 * g); return { dur: 4.5, n: 22, f: (p, u) => { const k = K(u, 0, 1, 0.55, 1, 0.66, 0.70, 0.84, 0.70, 0.95, 1, 1, 1), j = max(0, S(u * 7)); weide(p, tief, k); p.neck[0] -= 0.03 * j * k; p.neck[1] = 0.12 * S(u) * k; p.head[0] += 0.05 * j; p.head[1] = 0.05 * S(u * 7) * (1 - k); p.kiefer = 0.10 * max(0, S(u * 9)); p.tail = [0.04, 0.35 * S(u * 3) * max(0, S(u)), 0.06 * S(u * 3 + 0.2)]; } }; },
    sleep: () => ({ dur: 5, n: 16, f: (p, u) => { // Brustlage: Brustbein am Boden, Gewicht auf der rechten Hinterbacke, Vorderbeine untergeschlagen, beide Hinterbeine nach links vorn, Hals frei getragen
      const b = S(u); p.y = -0.418 + 0.004 * b; p.rot = [-0.03, 0, 0.20]; p.flex = 0.02; p.lende = 0.16; p.neck = [0.30 + 0.025 * b, 0.16 + 0.03 * S(u - 0.2), -0.10]; p.head = [0.16 + 0.02 * S(u - 0.1), 0.05, 0]; p.tail = [0.50, 0.50, 0.84]; p.zug = 1;
      p.legs[0] = [0.125, 0.052, 0.250, 2.75, 1.2, 0, 0.2, 0, 1]; p.legs[1] = [-0.085, 0.052, 0.235, 2.75, 1.2, 0, 0.2, 0, 1]; p.pole[0] = [0.35, 0, 1]; p.pole[1] = [-0.25, 0, 1];
  p.legs[2] = [0.185, 0.030, -0.045, -1.15, 0, 0, 0.55]; p.legs[3] = [0.030, 0.030, -0.015, -1.15, 0, 0, 0.55]; p.pole[2] = [0.30, 0.45, 0.85]; p.pole[3] = [-0.55, 0.30, 0.85]; } }),
    slash: d => ({ dur: 0.75, n: 16, once: 1, hit: 0.42, f: (p, u) => { if (d.war) { p.zug = 1; ruecken(p, rk.hieb(u)); const a = sin(PI * u); p.neck = [-0.08 * a, 0.10 * a, 0]; p.head = [0.20 * a, 0.05 * a, 0]; p.tail = [0.15 + 0.2 * a, 0.2 * S(u), 0]; return; } const w = K(u, 0, 0, 0.24, 1, 0.30, 1, [0.44, 'i'], -1, 0.58, -0.9, 1, 0), z = max(0, -w); p.z = -0.05 * w; p.y = -0.02 * abs(w); p.rot = [-0.07 * w, 0, 0]; p.neck = [-0.20 * w + 0.12, 0.10 * S(u), 0]; p.head = [-0.10 + 0.10 * z, 0, 0.10 * S(u * 2)]; p.kiefer = 0.25 * max(0, w); p.tail = [0.35, 0.3 * S(u * 3), 0]; } }),
    talk: () => ({ dur: 1.6, n: 18, f: (p, u) => { const b = max(0, S(u * 2)) ** 0.7; p.rot = [-0.02 * b, 0, 0]; p.neck = [-0.14 - 0.10 * b, 0.10 * S(u), 0]; p.head = [-0.06 - 0.16 * b, 0, 0]; p.kiefer = 0.22 * b; p.tail = [0.25, 0.4 * S(u * 3), 0]; } }),
    fall: d => ({ dur: 0.95, n: 18, once: 1, hit: 0.75, f: (p, u) => sturz(d, p, u) }), dead: d => ({ dur: 1, n: 2, once: 1, f: p => sturz(d, p, 1) }),
  };
  const weide = (p, t, k) => { p.rot = [BUECK[0] * k, 0, 0]; p.y = -BUECK[1] * g * k; p.flex = BUECK[2] * k; p.neck = [t * k, 0, 0]; p.head = [(BUECK[3] - t * 0.45) * k, 0, 0]; p.legs[0][2] += 0.075 * g; p.legs[1][2] -= 0.055 * g; };
  const maul = (d, p) => { const o = new Float32Array(NB * 12); loese(d, p, o); const k = P.HED * 12; return [0, 1, 2].map(i => o[k + i * 4] * MAUL[0] + o[k + i * 4 + 1] * MAUL[1] + o[k + i * 4 + 2] * MAUL[2] + o[k + i * 4 + 3]); };
  function maulTief(d, y) { let a = 0.6, b = 2.3; for (let i = 0; i < 24; i++) { const t = (a + b) / 2, p = leer(d); weide(p, t, 1); if (maul(d, p)[1] > y) a = t; else b = t; } return (a + b) / 2; }
  // Sturz: Der Kopf fliegt hoch, die Vorhand bricht ein, die Hinterhand folgt, dann kippt der schwere Rumpf auf die rechte Seite und federt einmal nach. Hals und Beine schlagen spaeter auf und bleiben schlaff liegen
  function sturz(d, p, u) {
    const v = K(u, 0, 0, [0.24, 'i'], 1, 1, 1), h = K(u, 0, 0, 0.12, 0, [0.46, 'i'], 1, 1, 1), k = K(u, 0, 0, 0.24, 0, 0.36, 0.05, [0.75, 'i'], 1, 0.81, 0.965, [0.88, 'i'], 1, 1, 1), nach = K(u, 0, 0, 0.52, 0, [0.84, 'i'], 1, 0.89, 0.90, [0.95, 'i'], 1, 1, 1), auf = K(u, 0, 0, [0.10, 'o'], 1, 0.34, 0, 1, 0), r = 1.50 * k, sitz = J[P.BOD][1] - FLANKE[0] - FLANKE[1] * cos(r); // sitz: so tief sinkt die Rumpfmitte, bis Bauch oder Flanke aufliegt
    p.zug = weich(u, 0, 0.12); p.rot = [0.24 * v * (1 - h) - 0.03 * auf, 0.12 * k, r]; p.x = -0.16 * g * k; p.y = -sitz * (0.34 * v + 0.66 * h); p.lende = 0.10 * h * (1 - k); p.neck = [-0.22 * auf + 0.34 * v * (1 - nach) + 0.30 * nach, 0.16 * k * (1 - nach) - 0.20 * nach, 0.10 * nach]; p.head = [-0.10 * auf + 0.18 * nach, -0.06 * nach, 0.05 * nach]; p.tail = [0.12 * (1 - k) + 0.55 * h * (1 - weich(k, 0.25, 1)), 0.30 * auf + 0.45 * h * (1 - k) - 0.75 * sin(PI * k) + 0.22 * nach, 0.10 + 0.70 * h * (1 - k)];
    const m = weich(k, 0.02, 0.62), bein = weich(u, 0.62, 0.90); p.legs.forEach((f, i) => { const e = LIEGT[i], q = i < 2 ? v : h, a = i < 2 ? [f[0] * (1 + 0.3 * q), 0.050 * q * g, f[2] - (i ? 0.100 : 0.075) * q * g, 2.45 * q, 1.2 * q, 0, 0.2 * q, 0, q] : [f[0] * (1 + (i > 2 ? -0.5 : 1.2) * q), 0.028 * q * g, f[2] + TRITT[i - 2] * q * g, -1.10 * q, 0, 0, 0.5 * q]; for (let j = 0; j < 9; j++) f[j] = (a[j] || 0) + ((e[j] || 0) - (a[j] || 0)) * m; p.pole[i] = i < 2 ? [0.3 * (i ? -1 : 1) * q * (1 - m), 0, 1] : [(i > 2 ? -0.5 : 0.3) * q * (1 - m), 0.35 * q * (1 - m), 1]; f[0] += p.x * m; f[1] += (0.075 + 0.05 * (i % 2 ^ 1)) * g * sin(PI * m) + 0.07 * g * m * (1 - bein) * (i % 2 ? 0.5 : 1); });
  }
  const B = { J, STAND, HMAX, leer, loese, hufbahn, FOLGE, GANG, maul, gang, ruecken, rk, weide, maulTief, sturz }; if (M.eigen) Object.assign(GANG, M.eigen(B)); return B;
}
