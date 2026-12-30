// Schräge Mauern und Palisaden. In der Simulation ist eine 45-Grad-Mauer eine Treppe aus Kacheln. Hier zeichnet jede Treppenkachel ein gerades Stück davon, so wird aus der Treppe eine glatte Mauer.
//
// Die Mitten der gemeinsamen Kanten einer Treppe liegen auf einer Geraden. Das Stück einer Kachel reicht von Kantenmitte zu Kantenmitte (Länge 0,707), die Fluchten liegen 0,607 links und rechts davon.
// Das ist fast genau dort, wo auch eine gerade Kachel in der Mitte ihrer Außenkante die Flucht hat: Leitern, Widder und Schützen stehen weiter richtig, die Simulation merkt nichts davon.
// Seite A liegt zur Ecke der Kachel hin, Seite B zur Kerbe. Entlang der Mauer wechseln sie sich ab. Am Übergang zu einer geraden Mauer oder einem Turm stoßen die Fluchten auf Gehrung zusammen:
// Außen am Knick zeichnet die Treppenkachel den geraden Rest mit, innen endet die gerade Nachbarkachel früher (knick()).
//
// Kantenrahmen wie in walls.js: s längs der Flucht nach rechts (von außen gesehen), y Höhe, o nach außen ab der gedachten Kachelkante.
// Schäden zeichnet bresche-mauer.js, dieselbe Datei wie an geraden Mauern (siehe „Beschädigt“): Stufen, Risse, Scharten und Bruchkanten sehen überall gleich aus.
// Den Holz-Erde-Wall zeichnet mauer-holz.js, heil und beschädigt (siehe dort seite()). Hier stehen nur die schrägen Rahmen dafür.
import { hash2 } from '../core/rng.js';
import { LAY, LAY_SCALE } from './textures.js';

const CONN = 0, INNER = 1, OUTER = 2, RAW = 3, DOCK = 4; // Kantenarten wie in walls.js
const Q = Math.SQRT1_2, H = Q / 2, T45 = Math.SQRT2 - 1; // Abstand der gedachten Kante von der Mittellinie, halbe Länge eines Stücks, Gehrung eines 45-Grad-Knicks
const PAAR = [-1, -1, -1, 0, -1, -1, 1, -1, -1, 3, -1, -1, 2, -1, -1, -1]; // Bitmuster der verbundenen Richtungen -> erstes Ende p, das zweite ist immer q = p + 1

// K = Werkzeuge, Maße und Farben der Mauerart (Feldstein in walls.js)
export function schraege(K) {
  const { C, E, EX, G, TN, TW, MS, WR, IN, PT, GAP, DX, DZ, WALL_MAX, ashlar, rowTop, cornerNoise, end, joint, merlon, ivy, tuft } = K, W0 = Q + IN, ZH = K.ZINNE ? K.ZINNE - 0.23 : 0.44; // halbe Dicke der Mauer, Höhe der Zinnen über der Brüstung
  let V, b, w, N, x, z, i, T, ring, st, p, q, px, pz, ax, az, nx, nz, LX = Q, LZ = Q, schief = false, russ = 1; // Kachel in Arbeit: Enden p und q, Mitte des Stücks, Richtung längs (von p nach q) und quer (zur Kerbe), Texturachse längs

  // ---------- Welche Kacheln gehören zu einer schrägen Mauer? ----------
  // V.dia[i]: 0 = keine, sonst 1 + p, ab Bit 3 die Kantenart der Seite A, ab Bit 6 die der Seite B.
  // Bedingung: genau zwei Anschlüsse über Eck, freie Kerbe, und mindestens ein Nachbar ist die Gegenstufe. Eine einzelne Ecke bleibt also eine Ecke
  function finde(v) {
    const n = v.N, W = v.world, { cls, bar, dia, typ } = v, kante = (j, d) => (cls[j] >> (4 * (d & 3))) & 15; typ.fill(0);
    for (let j = 0; j < n * n; j++) {
      const k = W.wk[j], X = j % n, Z = (j / n) | 0; if ((!k && !v.fallen[j]) || X < 1 || Z < 1 || X > n - 2 || Z > n - 2) continue; let m = 0, ok = true;
      for (let d = 0; d < 4; d++) { const e = k ? kante(j, d) : bar[j + DX[d] + DZ[d] * n] ? CONN : OUTER; if (e === CONN || e === RAW || e === DOCK) m |= 1 << d; else if (e !== INNER && e !== OUTER) ok = false; } // schlichte Kanten (Treppe, Ausguck) brauchen die gerade Kachel
      const a = PAAR[m]; if (!ok || a < 0) continue; const e = (a + 1) & 3, kerbe = j + DX[a] + DX[e] + (DZ[a] + DZ[e]) * n, id = W.occ[kerbe];
      if (bar[kerbe] || (id && v.live.has(id)) || (k && kante(j, a + 2) !== kante(j, a + 3))) continue; typ[j] = a + 1;
    }
    for (let j = 0; j < n * n; j++) {
      let c = 0; const t = typ[j]; if (t && W.wk[j] && !v.notschanze(j)) {
        const a = t - 1, e = (a + 1) & 3, g = ((a + 2) & 3) + 1, ja = j + DX[a] + DZ[a] * n, je = j + DX[e] + DZ[e] * n;
        if (typ[ja] === g || typ[je] === g) { const A = kante(j, a + 2); let B = 0; if (W.wk[je]) B = kante(je, a); if (B !== INNER && B !== OUTER && W.wk[ja]) B = kante(ja, e); if (B !== INNER && B !== OUTER) B = A === OUTER ? INNER : OUTER; c = t | A << 3 | B << 6; }
      }
      if (dia[j] !== c) { dia[j] = c; v.touch(j % n, (j / n) | 0); }
    }
  }
  // Freistehende Mauer: Eine Ecke entscheidet nach ihrer Schräge, wo außen ist, nicht für jede ihrer beiden freien Kanten einzeln
  const NN = [0, 0]; function richtung(v, j, d) {
    let m = 0; const n = v.N, X = j % n, Z = (j / n) | 0; NN[0] = DX[d]; NN[1] = DZ[d]; if (X < 1 || Z < 1 || X > n - 2 || Z > n - 2) return NN;
    for (let e = 0; e < 4; e++) if (v.bar[j + DX[e] + DZ[e] * n]) m |= 1 << e; const a = PAAR[m]; if (a >= 0) { NN[0] = -DX[a] - DX[(a + 1) & 3]; NN[1] = -DZ[a] - DZ[(a + 1) & 3]; } return NN;
  }
  // Gerade Mauer (x, z) neben einem Knick: An dessen Innenseite endet ihre Flucht d am Ende S schon in der Kachelmitte. Ohne schräge Nachbarkachel null.
  // knie sagt bresche-mauer.js, wie weit der Mauerkörper dort reicht (f vorn, t oben, h hinten: ganz bis zur Kachelgrenze) und wie nah der Schaden kommen darf
  const KNIE = { f: 0.5, t: 0.5, h: 0.5, fest: 0.34, nah: 0.3, festh: 0.34, mitte: true };
  function knick(v, x, z, d, S) {
    const c = v.dia[(z + DZ[S]) * v.N + x + DX[S]] & 7; if (!c) return null; const a = c - 1, e = (a + 1) & 3, o = (S + 2) & 3; if ((o === a ? e : o === e ? a : -1) !== d) return { c: 0, k: 0, x: 0, knie: KNIE };
    return { c: T45, k: 0, x: -0.5, g: v.ground(x + 0.5 + DX[d] * 0.5, z + 0.5 + DZ[d] * 0.5), knie: KNIE };
  }

  // ---------- Zeichenhilfen ----------
  function lage(v, b_, x_, z_, i_, T_, st_) {
    V = v; b = b_; w = v.world; N = v.N; x = x_; z = z_; i = i_; T = T_; st = st_; russ = st > 1 ? 0.8 : st ? 0.92 : 1; p = (v.dia[i] & 7) - 1; q = (p + 1) & 3; const ux = DX[p], uz = DZ[p], vx = DX[q], vz = DZ[q];
    px = x + 0.5 + (ux + vx) / 4; pz = z + 0.5 + (uz + vz) / 4; ax = (vx - ux) * Q; az = (vz - uz) * Q; nx = (ux + vx) * Q; nz = (uz + vz) * Q; LX = Q; LZ = p & 1 ? Q : -Q;
  }
  const seitenrahmen = s => { b.nx = nx * s; b.nz = nz * s; b.rx = b.nz; b.rz = -b.nx; b.cx = px + b.nx * (Q - 0.5); b.cz = pz + b.nz * (Q - 0.5); }; // s: -1 Seite A, 1 Seite B
  const stirnrahmen = s => { b.nx = ax * s; b.nz = az * s; b.rx = b.nz; b.rz = -b.nx; b.cx = px + b.nx * (H - 0.5); b.cz = pz + b.nz * (H - 0.5); }; // s: -1 Ende p, 1 Ende q
  const ort = (s, o) => [b.cx + b.rx * s + b.nx * (0.5 + o), b.cz + b.rz * s + b.nz * (0.5 + o)];
  const ton = P => { cornerNoise(V, P[0], P[1]); return [TN[3] * russ, TW[3], MS[3], WR[3]]; }; // Helligkeit, Wärme, Moos, Kalk an einem Weltpunkt: dieselben Muster wie an den Kachelecken gerader Mauern
  // Ersetzt Buf.quad, solange schräg gezeichnet wird: Textur in den Achsen der Mauer (x' quer, z' längs). Sonst wären die Quader um 41 % gestreckt
  function quadSchraeg(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    if (this.n + 4 > this.cap) this.grow(Math.ceil(this.cap * 1.6));
    const ux = cx - ax, uy = cy - ay, uz = cz - az, vx = dx - bx, vy = dy - by, vz = dz - bz; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l;
    const s = 1 / LAY_SCALE[this.lay], g = this.grain; let ua = 0, va = 1; if (Math.abs(ny) > 0.72) va = 2; else if (Math.abs(nx * LZ - nz * LX) > Math.abs(nx * LX + nz * LZ)) ua = 2; if (g >= 0 && ua === g) { ua = va; va = g; }
    const o = this.n, e = (x, y, z, j) => { const X = x * LZ - z * LX, Z = x * LX + z * LZ; this.vert(x, y, z, nx, ny, nz, (ua === 0 ? X : ua === 1 ? y : Z) * s, (va === 0 ? X : va === 1 ? y : Z) * s, j); };
    e(ax, ay, az, 0); e(bx, by, bz, 1); e(cx, cy, cz, 2); e(dx, dy, dz, 3); const I = this.i; let k = this.ni; I[k++] = o; I[k++] = o + 1; I[k++] = o + 2; I[k++] = o; I[k++] = o + 2; I[k++] = o + 3; this.ni = k;
  }
  // Quader, dessen Enden innen (o0) und außen (o1) verschieden weit reichen. Flächen wie Buf.fb: 1 außen, 2 innen, 4 links, 8 rechts, 16 oben, 32 unten
  function keil(l0, l1, r0, r1, y0, y1, o0, o1, f = 31) {
    if (f & 1) b.fq(l1, y0, o1, r1, y0, o1, r1, y1, o1, l1, y1, o1); if (f & 2) b.fq(r0, y0, o0, l0, y0, o0, l0, y1, o0, r0, y1, o0); if (f & 4) b.fq(l0, y0, o0, l1, y0, o1, l1, y1, o1, l0, y1, o0);
    if (f & 8) b.fq(r1, y0, o1, r0, y0, o0, r0, y1, o0, r1, y1, o1); if (f & 16) b.fq(l1, y1, o1, r1, y1, o1, r0, y1, o0, l0, y1, o0); if (f & 32) b.fq(l0, y0, o0, r0, y0, o0, r1, y0, o1, l1, y0, o1);
  }

  // ---------- Steinmauer ----------
  function kachel(v, b_, x_, z_, i_, T_, ring_, st_) {
    ring = ring_; lage(v, b_, x_, z_, i_, T_, st_); const A = v.dia[i] >> 3 & 7, B = v.dia[i] >> 6 & 7, g = ((p + 2) & 3) + 1, jp = i + DX[p] + DZ[p] * N, jq = i + DX[q] + DZ[q] * N;
    const art = (d, j) => E[d] === DOCK ? 2 : E[d] === RAW ? 3 : (v.dia[j] & 7) === g ? 0 : 1, kp = art(p, jp), kq = art(q, jq); // Ende: 0 schräg weiter, 1 gerade Mauer, 2 Turm oder Tor, 3 Bruchkante
    if (b.stoff?.schraeg) return holz(kp, kq, jp, jq, A, B);
    russ = 1; if (st || kp === 3 || kq === 3 || (!kp && v.stage(jp)) || (!kq && v.stage(jq))) return beschaedigt(kp, kq, jp, jq, A, B);
    if (kp === 1 || kp === 2) knie(kp, p, (p + 3) & 3, jp, A, B); if (kq === 1 || kq === 2) knie(kq, q, (p + 2) & 3, jq, A, B); // gerade Reste, in Weltachsen gezeichnet
    schief = true; b.quad = quadSchraeg;
    decke(kp, p, -1); decke(kq, q, 1); strecke(-1, A, kq, kp, jq, jp); strecke(1, B, kp, kq, jp, jq);
    if (!kp) absatz(-1, jp, A, B); if (!kq) absatz(1, jq, B, A);
    delete b.quad; schief = false; b.m(0); b.w(0, 0, 0, 0); b.grain = -1;
  }
  const gleichHoch = j => w.wk[j] === w.wk[i] && Math.abs(V.topOf(j) - T) < 0.02;

  // Lauffläche der Hälfte zum Ende d hin (sg = -1 Ende p, 1 Ende q). Punkte (t längs, v quer), Vielecke in beliebigem Umlaufsinn
  // von > 0: nur das Stück ab dort, für beschädigte Kacheln (den Rest der Lauffläche zeichnet bresche-mauer.js)
  function decke(k, d, sg, von = 0) {
    const t0 = ton([px, pz]), t1 = ton([px + ax * H * sg, pz + az * H * sg]), e = k === 2 ? EX[d] : 0, C1 = [H + 0.4 * Q, -0.4 * Q], C2 = [H - 0.4 * Q, 0.4 * Q], M = (0.5 + IN) / 0.4; for (const c of [C1, C2]) { c[0] = H + (c[0] - H) * M; c[1] *= M; } // C1, C2: Ecken der geraden Nachbarmauer an der Kachelgrenze
    const flach = (...P) => { let a = 0; for (let j = 0; j < P.length; j++) { const [s, u] = P[j], [o, r] = P[(j + 1) % P.length]; a += (s * sg * ax + u * nx) * (o * sg * az + r * nz) - (o * sg * ax + r * nx) * (s * sg * az + u * nz); } if (a > 0) P.reverse(); while (P.length < 4) P.push(P[P.length - 1]);
      const f = []; for (let j = 0; j < 4; j++) { const [s, u] = P[j], m = Math.min(1, Math.max(0, s / H)); b.K[j] = t0[0] + (t1[0] - t0[0]) * m; b.W[j] = t0[1] + (t1[1] - t0[1]) * m; f.push(px + ax * s * sg + nx * u, T, pz + az * s * sg + nz * u); } b.quad(...f); };
    b.grain = b.stoff?.schraeg ? 0 : -1; b.col(ring ? C.deck : C.lowDeck, ring ? LAY.ASHLAR : LAY.COBBLE).a(0.86).m(0);
    if (k === 0) { flach([0, -W0], [H, -W0], [H, W0], [0, W0]); return; }
    if (von) { flach([von, -W0 - T45 * IN], C1, [von, 0]); flach([von, W0 + T45 * IN], [H - T45 * IN, W0], [von, W0]); } else { flach([0, -W0], [H + T45 * IN, -W0], C1, C2); flach([0, -W0], C2, [0, W0]); flach(C2, [H - T45 * IN, W0], [0, W0]); } if (e > 0) flach(C1, [C1[0] + e * Q, C1[1] + e * Q], [C2[0] + e * Q, C2[1] + e * Q], C2);
  }

  // Seite s (-1 = A, 1 = B) des schrägen Stücks. kl, kr = Art des linken und rechten Endes, jl, jr = Nachbarkacheln dort. Liefert Enden der Flucht, Zinnen und offene Enden der Brüstung
  function rand(s, e, kl, kr, jl, jr) {
    const g = k => (k === 0 || k === 3 ? 0 : -s * T45), gl = g(kl), gr = g(kr), s0 = o => -(H + gl * o), s1 = o => H + gr * o, knickt = k => k === 1 || k === 2;
    const weiter = j => gleichHoch(j) && (V.dia[j] >> (s < 0 ? 6 : 3) & 7) === OUTER, wl = kl === 0 && weiter(jl), wr = kr === 0 && weiter(jr), zin = [];
    if (e === OUTER && ring) { // Zinnen sitzen auf den Stößen der Stücke, die Lücke liegt in der Mitte: dort steht der Schütze. Neben einem Knick nach innen ist die Zinne so breit wie an der geraden Mauer
      const far = s < 0 ? (p + 3) & 3 : (p + 2) & 3, jf = jr + DX[far] + DZ[far] * N, breit = s > 0 && knickt(kl) ? 0.37 : 0.205, dort = s < 0 && (V.dia[jf] & 7) !== p + 1 && !V.fallen[jf] ? 0.37 : 0.205; // rechts folgt das Stück jr; auf dieser Seite hat es den Knick nach innen, wenn hier Seite A liegt
      if (kr === 0) zin.push([H - breit, wr ? H + dort : H, 12, wr]); if (kl === 0 && !wl) zin.push([-H, -H + (s > 0 && knickt(kr) ? 0.37 : 0.205), 12, false]);
    }
    return { s0, s1, zin, zu: (wl ? 0 : 4) | (wr ? 0 : 8), dl: knickt(kl) && s > 0 ? 0.88 : 1, dr: knickt(kr) && s > 0 ? 0.88 : 1 };
  }
  const kerbe = () => i + DX[p] + DX[q] + (DZ[p] + DZ[q]) * N;
  function strecke(s, e, kl, kr, jl, jr) { const R = rand(s, e, kl, kr, jl, jr); seitenrahmen(s); seite(s < 0 ? 4 : 5, e, R.s0, R.s1, R.s0, R.s1, R.zin, R.zu, s > 0 && w.moat[kerbe()] === 2 ? 1.35 : 0.3, R.dl, R.dr); }
  // Übergang zur geraden Mauer oder zum Turm am Ende d: h = Außenkante, auf der noch ein halbes gerades Stück steht
  function knie(k, d, h, j, A, B) {
    const f = d === q ? -1 : 1, e = end(V, x, z, h, d, T), cx = x + 0.5, cz = z + 0.5; b.frame(cx, cz, h);
    const rand = o => f * (0.5 - e.c * o + e.x), krone = () => f * (e.k > 0 ? (A === OUTER ? 0.5 + PT : f < 0 ? 0.94 : 0.41) : 0.5 + e.x), mitte = o => -f * T45 * o, weiter = k === 1 && e.k === 0 && !e.x && gleichHoch(j) && (b.stoff?.schraeg || !SV.betroffen(V, j, V.stage(j))) && ((V.cls[j] >> (4 * h)) & 15) === OUTER, zin = [];
    if (A === OUTER && ring) { if (f > 0) zin.push([GAP, weiter ? 1 - GAP : krone(), 12, weiter]); else if (!weiter) zin.push([krone(), -GAP, 12, false]); }
    seite(h, A, f < 0 ? rand : mitte, f < 0 ? mitte : rand, f < 0 ? krone : mitte, f < 0 ? mitte : krone, zin, (f < 0 && weiter ? 0 : 4) | (f > 0 && weiter ? 0 : 8), 0.3);
    if (b.stoff?.schraeg) b.stoff.schraeg.stuetze(0, V.ground(...ort(0, IN + 0.1)) - 0.1, T - (A === OUTER ? 0.12 : 0.14), 0.125, ton(ort(0, 0))[0]); // Eckpfosten deckt die Stöße der Stämme
    b.frame(cx, cz, d); b.grain = -1; const t = ton(ort(0, 0)); b.w(t[1], t[1], t[1], t[1]); joint(V, b, x, z, i, d, T, t[0], t[0], ring);
    // Innenseite des Knicks: Ebene der geraden Mauer jenseits der Kachelgrenze
    const u = d === q ? p : q, sp = (a, c) => (d === q ? [a, c] : [-c, -a]); b.frame(cx, cz, u);
    if (k === 2) { if (EX[d] > 0.52) { const l = o => 1 + T45 * o, r = () => 0.5 + EX[d]; d === q ? seite(u, B, l, r, l, r, [], 12, 0.3) : seite(u, B, o => -r(o), o => -l(o), o => -r(o), o => -l(o), [], 12, 0.3); } return; }
    const up = V.topOf(j) - T, [s0, s1] = sp(0.5, 1 + T45 * IN); b.grain = -1; if (Math.abs(up) > 0.004) { b.col(ring ? C.stone : C.low, ring ? LAY.ASHLAR : LAY.RUBBLE).k(t[0]).a(0.8, 0.95); up < 0 ? b.fb(s0, s1, T + up - 0.02, T, IN, IN, 2) : b.fb(s0, s1, T - 0.02, T + up, IN, IN, 1); }
    if (!b.stoff?.schraeg && B === OUTER && ((V.cls[j] >> (4 * u)) & 15) === OUTER) { const y = V.topOf(j) + (ring ? 0.23 : 0.3), a = 1 - T45 * PT, c = 1 - T45 * 0.012; b.col(ring ? C.stone : C.low, ring ? LAY.ASHLAR : LAY.RUBBLE).k(t[0]).a(0.95); b.fb(...sp(a, 1), y - 0.4, y, -PT, -PT, 2); d === q ? b.fq(c, y, -0.012, 1, y, -0.012, 1, y, -PT, a, y, -PT) : b.fq(-1, y, -0.012, -c, y, -0.012, -a, y, -PT, -1, y, -PT); } // Zwickel hinter der Brüstung der Nachbarkachel, die dort stumpf endet
  }

  // Eine Mauerseite zwischen den Enden s0(o) und s1(o); k0, k1 = Enden der Krone. Aufbau und Maße wie stoneTile() in walls.js
  function seite(h, e, s0, s1, k0, k1, zin, zu, tief, dl = 1, dr = 1) {
    if (b.stoff?.schraeg) return wall(h, e, s0, s1, k0, k1, zu, tief);
    const PL = ort(s0(0), 0), PR = ort(s1(0), 0), l = ton(PL), r = ton(PR), gl = V.ground(...PL), gr = V.ground(...PR), kl = l[0], kr = r[0], ph = ring ? 0.56 : 0.3, crown = e === OUTER ? (ring ? T - 0.29 : T - 0.1) : ring ? T - 0.16 : T - 0.04, pl = Math.min(gl + ph, crown - 0.35), pr = Math.min(gr + ph, crown - 0.35), sA = s0(IN), sB = s1(IN);
    const face = ring ? C.stone : C.low, lay = ring ? LAY.ASHLAR : LAY.RUBBLE, ym = Math.max(pl, pr) + 0.1 < T - 1.15 ? T - 1.15 : (crown + Math.max(pl, pr)) / 2; b.grain = -1; b.w(l[1], r[1], r[1], l[1]); sockel(s0, s1, gl, gr, pl, pr, l, r, tief, dl, dr);
    b.col(face, lay, C.moss).k(kl * 0.86 * dl, kr * 0.86 * dr, kr * 1.03 * dr, kl * 1.03 * dl).a(0.8, 1).m(l[2] * 0.55, r[2] * 0.55, 0, 0); b.fq(sA, pl + 0.045, IN, sB, pr + 0.045, IN, sB, ym, IN, sA, ym, IN);
    b.col(face, lay, C.warm).k(kl * 1.03 * dl, kr * 1.03 * dr, kr * 0.88 * dr, kl * 0.88 * dl).a(1, 0.76).m(l[3] * 0.5, r[3] * 0.5, r[3], l[3]); b.fq(sA, ym, IN, sB, ym, IN, sB, crown, IN, sA, crown, IN);
    if (ring) steine(h, e, Math.max(pl, pr) + 0.08, e === OUTER ? T - 0.35 : crown - 0.02, sA, sB, (kl + kr) / 2);
    if (e === OUTER) brustwehr(h, s0, s1, k0, k1, l, r, zin, zu); else if (ring) bohlen(h, k0, k1, (kl + kr) / 2); else randsteine(h, k0, k1, (kl + kr) / 2);
    if (sB - sA > 0.4) ivy(b, x, z, h, gl, gr, T - (e === OUTER ? 0.4 : 0.2), sA, sB); fuss(h, s0(0.06), s1(0.06));
  }
  function sockel(s0, s1, gl, gr, pl, pr, l, r, tief, dl = 1, dr = 1) { // Anlauf und heller Absatz
    const kl = l[0] * dl, kr = r[0] * dr; b.col(ring || b.stoff ? C.plinth : C.low, LAY.RUBBLE, C.moss).k(kl * 0.94, kr * 0.94, kr, kl).a(0.52, 0.86).m(l[2] * 0.9, r[2] * 0.9, r[2] * 0.45, l[2] * 0.45); b.fq(s0(0.07), gl - tief, 0.07, s1(0.07), gr - tief, 0.07, s1(-0.045), pr, -0.045, s0(-0.045), pl, -0.045);
    b.col(C.cap, LAY.PLAIN, C.moss).k(kl * 1.08, kr * 1.08).a(0.9).m(l[2] * 0.8, r[2] * 0.8, r[2] * 0.6, l[2] * 0.6); b.fq(s0(-0.045), pl, -0.045, s1(-0.045), pr, -0.045, s1(IN), pr + 0.045, IN, s0(IN), pl + 0.045, IN);
  }
  const achse = () => (schief ? [b.cx * LX + b.cz * LZ, b.rx * LX + b.rz * LZ] : b.rx ? [b.cx, b.rx] : [b.cz, b.rz]); // Texturlage bei s = 0 und Laufsinn
  // Einzelne Quader treten vor, andere sind nur anders getönt. Umrisse decken sich mit der Textur
  function steine(h, e, y0, y1, lo, hi, k, frei) { // frei(s0, s1, y0, y1): steht dieser Stein noch?
    if (b.stoff) return b.stoff.relief(V, b, x, z, h, e, frei, y0, y1, lo + 0.03, hi - 0.03, k, k); // Backstein bringt eigenen Schmuck mit (mauer-orden.js)
    const [c0, sg] = achse(), L = hi - lo, n = Math.round((e === OUTER ? 3 : 2) * L), m = Math.round((e === OUTER ? 7 : 5) * L), lim = 0.1; b.grain = -1;
    for (let j = 0; j < n + m; j++) {
      const f = j < n, s = lo + L * hash2(x * 5 + j, z * 3 + h, f ? 201 : 221), y = f ? y0 + (y1 - y0) * hash2(x + j * 7, z * 7 + h, 203) : y0 + (y1 - y0) * ((j - n + hash2(x + j * 3, z * 11 + h, 223)) / m), R = ashlar(c0 + s * sg, y), g = hash2(j, x * 5 + z + h, 227);
      let a = (R[0] - c0) * sg, c = (R[1] - c0) * sg; if (a > c) { const t = a; a = c; c = t; } const ya = R[2] + 0.009, yb = R[3] - 0.009; a += 0.011; c -= 0.011; if (ya < y0 || yb > y1 || a < lo - lim || c > hi + lim || c - a < 0.1 || (frei && !frei(a, c, ya, yb))) continue;
      if (f) { if (a < lo || c > hi) continue; const t = 0.022 + 0.018 * hash2(j + x, z, 209); b.col(C.stone, LAY.ASHLAR, C.warm).k(k * (0.93 + 0.2 * g)).a(0.95, 1).m(0.5 * hash2(j, x * 7 + z, 211)); b.M[2] = b.M[3] = b.M[0]; b.fb(a, c, ya, yb, IN, IN + t, 1 | 4 | 8 | 16); }
      else { if (hash2(x * 3 + j, z * 7 + h, 225) < 0.42) b.col(C.grey, LAY.ASHLAR).k(k * (0.8 + 0.22 * g)); else { b.col(C.stone, LAY.ASHLAR, C.warm).k(k * (0.9 + 0.22 * g)); b.m(0.1 + 0.4 * g); b.M[2] = b.M[3] = b.M[0]; } b.a(0.94, 1); const o = IN + 0.008; b.fq(a, ya, o, c, ya, o, c, yb, o, a, yb, o); }
      b.m(0);
    }
  }
  // Brustwehr mit Gurtgesims und Zinnen; niedrige Mauer: unregelmäßige Decksteine
  function brustwehr(h, s0, s1, k0, k1, l, r, zin, zu) {
    const h0 = ring ? 0.23 : 0.3, y0 = ring ? T - 0.18 : T - 0.1, o1 = ring ? -0.012 : -0.03, yb = T + h0, kl = l[0], kr = r[0], k = (kl + kr) / 2, n = Math.max(1, Math.round((s1(0) - s0(0)) / 0.34)), P = (t, o, a = s0, c = s1) => a(o) + (c(o) - a(o)) * t; b.grain = -1;
    const teil = j => (j <= 0 ? 0 : j >= n ? 1 : (j + 0.3 * (hash2(x * 3 + j, z, 41 + h) - 0.5)) / n);
    if (ring) for (let j = 0; j < n; j++) {
      const a = teil(j), c = teil(j + 1), e = hash2(x * 3 + j, z * 5 + h, 61), o = 0.012 + 0.022 * e, f = k * (0.98 + 0.14 * hash2(j + x, z * 3, 63)), y = T - 0.335 + 0.02 * e, g = 0.006, u = j ? s0 : k0, v = j < n - 1 ? s1 : k1, L0 = P(a, IN, u, s1) + g, L1 = P(a, o, u, s1) + g, R0 = P(c, IN, s0, v) - g, R1 = P(c, o, s0, v) - g; if (R0 - L0 < 0.03) continue;
      b.col(C.cap, LAY.PLAIN).k(f * 0.8, f * 0.8, f, f).a(0.7, 0.95); b.fq(L0, y, IN, R0, y, IN, R1, y + 0.075, o, L1, y + 0.075, o); b.k(f).a(0.95); keil(L0, L1, R0, R1, y + 0.075, T - 0.165 + 0.01 * e, IN, o, 1 | 4 | 8 | 16);
    }
    const body = ring ? C.stone : C.low, lay = ring ? LAY.ASHLAR : LAY.RUBBLE, wand = (a, c, f) => { b.col(body, lay, C.warm).k(kl, kr).a(0.9, 1).m(l[3] * 0.6, r[3] * 0.6, r[3] * 0.6, l[3] * 0.6); keil(P(a, -PT, k0, k1), P(a, o1, k0, k1), P(c, -PT, k0, k1), P(c, o1, k0, k1), y0, yb, -PT, o1, 1 | 2 | 16 | f); b.m(0); };
    b.col(ring ? C.stone : C.low, ring ? LAY.ASHLAR : LAY.RUBBLE, C.warm).k(kl, kr).a(0.9, 1).m(l[3] * 0.6, r[3] * 0.6, r[3] * 0.6, l[3] * 0.6); keil(k0(-PT), k0(o1), k1(-PT), k1(o1), y0, yb, -PT, o1, 1 | 2 | 16 | zu); b.m(0);
    if (!ring) { for (let j = 0; j < n; j++) { const e = hash2(x * 7 + j, z * 5 + h, 141), g = 0.012, o0 = -PT - 0.025, o2 = o1 + 0.03; b.col(C.cap, LAY.PLAIN).k(k * (0.9 + 0.24 * hash2(j, x * 3 + z, 143))).a(0.95, 1); keil(P(j / n, o0, k0, k1) + g, P(j / n, o2, k0, k1) + g, P((j + 1) / n, o0, k0, k1) - g, P((j + 1) / n, o2, k0, k1) - g, yb - 0.005, yb + 0.075 + 0.05 * e, o0, o2, 31); } return; }
    for (const [a, c, f, slit] of zin) if (c - a > 0.07) { const [X, Z] = ort((a + c) / 2, 0); merlon(b, a, c, yb, ZH + 0.05 * (hash2(Math.round(X * 4), Math.round(Z * 4), 81) - 0.5), k, f, 0, slit); }
  }
  // Innenseite: offener Wehrgang mit Bohlen auf Randbalken und Knaggen. An Knicken fächern sich die Bohlen auf
  function bohlen(h, k0, k1, k) {
    const D = -0.44, ov = 0.09, n = Math.max(1, Math.round((k1(ov) - k0(ov)) / 0.235)), P = (t, o) => k0(o) + (k1(o) - k0(o)) * t, quer = b.nx !== 0 ? 0 : 2, laengs = b.nx !== 0 ? 2 : 0;
    for (let j = 0; j < n; j++) { const e = hash2(x * 11 + j, z * 7 + h, 101), f = hash2(x * 5 + j, z * 13 + h, 103); const o = ov - 0.055 * f, a = D + 0.03 * e, g = 0.008; b.col(f > 0.62 ? C.boardGrey : C.board, LAY.PLANKS).k(k * (0.82 + 0.36 * e)).a(0.96); b.grain = quer; keil(P(j / n, a) + g, P(j / n, o) + g, P((j + 1) / n, a) - g, P((j + 1) / n, o) - g, T - 0.03, T + 0.022 + 0.012 * f, a, o, 1 | 16 | (j ? 0 : 4) | (j < n - 1 ? 0 : 8)); }
    b.grain = laengs; b.col(C.beam, LAY.TIMBER).k(k).a(0.7); keil(k0(IN - 0.12), k0(0), k1(IN - 0.12), k1(0), T - 0.13, T - 0.03, IN - 0.12, 0, 1 | 4 | 8 | 16); b.grain = 1; const m = (k0(0) + k1(0)) / 2;
    for (const s of k1(0) - k0(0) > 0.6 ? [m - 0.19, m + 0.19] : [m]) { b.a(0.6, 0.75).k(k * 1.05); b.fq(s - 0.035, T - 0.46, IN + 0.012, s + 0.035, T - 0.46, IN + 0.012, s + 0.035, T - 0.12, -0.003, s - 0.035, T - 0.12, -0.003); b.fq(s - 0.035, T - 0.12, IN, s - 0.035, T - 0.46, IN, s - 0.035, T - 0.46, IN + 0.012, s - 0.035, T - 0.12, -0.003); b.fq(s + 0.035, T - 0.46, IN + 0.012, s + 0.035, T - 0.46, IN, s + 0.035, T - 0.12, IN, s + 0.035, T - 0.12, -0.003); }
    b.grain = -1;
  }
  function randsteine(h, k0, k1, k) { // niedrige Mauer innen
    const n = Math.max(1, Math.round((k1(0) - k0(0)) / 0.34)), P = (t, o) => k0(o) + (k1(o) - k0(o)) * t; for (let j = 0; j < n; j++) { const e = hash2(x * 11 + j, z * 7 + h, 121); const o0 = -0.24 - 0.05 * e, o1 = -0.06 + 0.03 * e, g = 0.01; b.col(C.cap, LAY.PLAIN).k(k * (0.92 + 0.2 * e)).a(0.95); keil(P(j / n, o0) + g, P(j / n, o1) + g, P((j + 1) / n, o0) - g, P((j + 1) / n, o1) - g, T - 0.1, T + 0.02 + 0.03 * e, o0, o1, 31); }
  }
  // Mauerfuß: getretene Erde und Grasbüschel verdecken die harte Kante zum Gelände
  function fuss(h, a, c) {
    const m = (a + c) / 2, [X, Z] = ort(m, 0.2), j = Math.floor(Z) * N + Math.floor(X); if (X < 0 || Z < 0 || X >= N || Z >= N || w.occ[j] || w.moat[j] || (w.wk[j] && j !== i)) return; b.grain = -1;
    const Y = (s, o) => V.ground(...ort(s, o)) + 0.022, br = s => { const [X, Z] = ort(s, 0); return 0.17 + 0.12 * hash2(Math.round(X * 4), Math.round(Z * 4), 403); }, wl = br(a), wr = br(c), wm = 0.2 + 0.12 * hash2(x * 3 + h, z, 401);
    b.col(C.earth, LAY.SOIL, C.turf).k(0.82).a(0.72, 0.6).m(0.72, 0.72, 0.12, 0.12); b.fq(a, Y(a, wl), wl, m, Y(m, wm), wm, m, Y(m, 0), 0, a, Y(a, 0), 0); b.fq(m, Y(m, wm), wm, c, Y(c, wr), wr, c, Y(c, 0), 0, m, Y(m, 0), 0); b.m(0);
    const e = hash2(x * 7, z * 5 + h, 405); if (e < 0.42) { const s = a + (c - a) * hash2(x, z * 3 + h, 407), o = 0.07 + 0.14 * e, [X, Z] = ort(s, o); tuft(b, X, Y(s, o) - 0.03, Z, 0.13 + 0.22 * e, false, x * 3 + z * 7); }
  }

  // Höhenversatz zwischen zwei schrägen Stücken am Ende s (-1 = p, 1 = q); el, er = Seitenart links und rechts, in Laufrichtung gesehen von außen
  function absatz(s, j, el, er, lim = [0, 0, 0, 0]) { // lim wie in joint(): dort fehlt die Krone
    const up = V.topOf(j) - T; if (Math.abs(up) < 0.004) return; stirnrahmen(s); const t = ton(ort(0, 0)), k = t[0], inn = e => (e === OUTER ? Q - PT : Q + 0.02), a = Math.max(-inn(el), -Q + lim[2]), c = Math.min(inn(er), Q - lim[3]), body = ring ? C.stone : C.low, lay = ring ? LAY.ASHLAR : LAY.RUBBLE; b.grain = -1; b.w(t[1], t[1], t[1], t[1]);
    if (up < 0) { b.col(body, lay, C.warm).k(k).a(0.72, 0.95).m(0); if (!lim[0] && !lim[1]) b.fb(-W0, W0, T + up - 0.02, T, IN, 0, 1); if (up < -0.12) { b.col(C.cap, LAY.PLAIN).k(k * 1.05).a(0.95); b.fb(Math.max(-W0, a), Math.min(W0, c), T - 0.075, T + 0.012, -0.24, 0.025, 1 | 4 | 8 | 16); } return; }
    if (up <= 0.07 || up > WALL_MAX) return; const n = Math.max(1, Math.round(up / 0.2)), run = Math.min(0.155, 0.62 / n);
    for (let e = 1; e < n; e++) { const y = T + up * (n - e) / n, f = 0.97 + 0.09 * hash2(e, x * 3 + z, 12), o0 = -e * run - 0.012, o1 = -(e - 1) * run; b.col(body, lay).k(k * f).a(0.76, 0.94); b.fb(a + 0.015, c - 0.015, T - 0.01, y - 0.05, o0 + 0.014, o1, 2 | 4 | 8); b.col(C.cap, LAY.PLAIN).k(k * f * 1.06).a(0.95, 1); b.fb(a, c, y - 0.05, y, o0, o1, 2 | 4 | 8 | 16); }
  }

  // ---------- Beschädigt: bresche-mauer.js zeichnet das Stück, als wäre es eine gerade Kachel ----------
  // Gedachte Kachel: 1 lang statt 0,707, 0,8 dick statt 1,214, Achse x längs der Mauer. Alle Stücke einer schrägen Mauer liegen dort in einer Reihe, darum passen auch die Nähte.
  // quadG, vertG und stoneG legen alles, was dort gezeichnet wird, an seinen Platz in der Welt. Quer bleiben Brustwehr, Bohlen und Bruchtiefen in echter Größe, nur die Mitte wird gedehnt.
  // Längs rechnet ashlarG um: Steine und Textur sind so lang wie an der heilen Mauer.
  const NG = 4096, OFF = 1024, DICK = 0.5 + IN, MEHR = Q - 0.5, MITTE = 0.05; // Breite und Nullpunkt der gedachten Welt, halbe Dicke dort, Unterschied zur echten halben Dicke, halbe Breite des gedehnten Streifens
  let SV = { betroffen: () => false }, SG = null, xg = 0, zg = 0, ig = 0, qx = 0, qz = 0, sg0 = 1, sgl = 1, dreh = 0, roh = false, gleich = false, RX = 0, RZ = 0; // Mitte und Nummer der gedachten Kachel, Richtung ihrer z-Achse, Seite an Kante 0, Ende an Kante 1
  const kG = [0, 0, 0, 0], jG = [0, 0, 0, 0], RG = [null, null, null, null], echt = j => (j === ig ? i : j === ig + 1 ? jG[1] : jG[3]);
  const VG = { N: NG, cls: {}, world: {}, stage: j => V.stage(echt(j)), topOf: j => V.topOf(echt(j)), wkAt: (X, Z) => VG.world.wk[Z * NG + X] || 0, team: () => V.team(i), ground: (X, Z) => { welt(X, Z); return V.ground(RX, RZ); } };
  function welt(X, Z) { const s = (X - xg) * Q, v = Z - zg, a = Math.abs(v), d = gleich ? a : a < MITTE ? a * (1 + MEHR / MITTE) : a + MEHR, e = v < 0 ? -d : d; RX = px + LX * s + qx * e; RZ = pz + LZ * s + qz * e; }
  function quadG(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    const W = this.warp, g = this.grain; if (W) { let q = W(ax, ay, az); ax += this.wx * q; az += this.wz * q; q = W(bx, by, bz); bx += this.wx * q; bz += this.wz * q; q = W(cx, cy, cz); cx += this.wx * q; cz += this.wz * q; q = W(dx, dy, dz); dx += this.wx * q; dz += this.wz * q; }
    welt(ax, az); ax = RX; az = RZ; welt(bx, bz); bx = RX; bz = RZ; welt(cx, cz); cx = RX; cz = RZ; welt(dx, dz);
    this.warp = null; this.grain = g === 0 ? 2 : g === 2 ? 0 : g; roh = true;
    if (ay === T && by === T && cy === T && dy === T) grenze(this, ax, az, bx, bz, cx, cz, RX, RZ); else quadSchraeg.call(this, ax, ay, az, bx, by, bz, cx, cy, cz, RX, dy, RZ); roh = false; this.warp = W; this.grain = g;
  }
  // Lauffläche am Knick: nur bis zur Kachelgrenze, dahinter liegt schon die der geraden Mauer. Farben und Nässe werden an der Schnittkante gemittelt
  function grenze(b_, ...P) {
    const A0 = [b_.K, b_.A, b_.M, b_.W].map(L => [...L]); let LL = [[0, 1, 2, 3].map(j => [P[j * 2], P[j * 2 + 1], ...A0.map(a => a[j])])];
    const teil = (L, f) => { const M = []; for (let j = 0; j < L.length; j++) { const a = L[j], c = L[(j + 1) % L.length], fa = f(a), fc = f(c); if (fa < 1e-6) M.push(a); if ((fa < -1e-6 && fc > 1e-6) || (fa > 1e-6 && fc < -1e-6)) { const t = fa / (fa - fc); M.push(a.map((q, m) => q + (c[m] - q) * t)); } } return M; }; // behält, wo f <= 0 ist
    for (const e of [-1, 1]) { const k = e < 0 ? kP : kQ; if (k !== 1 && k !== 2) continue; const l = v => ((v[0] - px) * ax + (v[1] - pz) * az) * e, u = v => (v[0] - px) * nx + (v[1] - pz) * nz, f = v => l(v) - H + u(v), M = W0 + T45 * IN - H; LL = LL.flatMap(L => [teil(L, f), teil(teil(L, v => -f(v)), v => l(v) - u(v) + M)]).filter(L => L.length > 2); }
    for (const L of LL) for (let j = 1; j + 1 < L.length; j += 2) { const V4 = [L[0], L[j], L[j + 1], L[Math.min(j + 2, L.length - 1)]]; V4.forEach((v, n) => { b_.K[n] = v[2]; b_.A[n] = v[3]; b_.M[n] = v[4]; b_.W[n] = v[5]; }); quadSchraeg.call(b_, V4[0][0], T, V4[0][1], V4[1][0], T, V4[1][1], V4[2][0], T, V4[2][1], V4[3][0], T, V4[3][1]); }
    [b_.K, b_.A, b_.M, b_.W].forEach((a, m) => { for (let j = 0; j < 4; j++) a[j] = A0[m][j]; });
  }
  function vertG(X, y, Z, nx, ny, nz, u, v, j) {
    const v0 = Object.getPrototypeOf(this).vert; if (roh) return v0.call(this, X, y, Z, nx, ny, nz, u, v, j);
    const W = this.warp; if (W) { const q = W(X, y, Z); X += this.wx * q; Z += this.wz * q; } welt(X, Z); nx /= Q; const mx = nx * LX + nz * qx, mz = nx * LZ + nz * qz, l = 1 / (Math.hypot(mx, ny, mz) || 1); this.warp = null; v0.call(this, RX, y, RZ, mx * l, ny * l, mz * l, u, v, j); this.warp = W;
  }
  function stoneG(X, y, Z, hx, hy, hz, yaw, tilt) { // lose Steine behalten Form und Größe
    const s0 = Object.getPrototypeOf(this).stone; if (roh) return s0.call(this, X, y, Z, hx, hy, hz, yaw, tilt);
    const W = this.warp; if (W) { const q = W(X, y, Z); X += this.wx * q; Z += this.wz * q; } welt(X, Z); this.warp = null; this.quad = quadSchraeg; roh = true; s0.call(this, RX, y, RZ, hx, hy, hz, yaw + dreh, tilt); roh = false; this.quad = quadG; this.warp = W;
  }
  // Zeichnet zwischendurch mit den Werkzeugen der heilen Mauer in der Welt, geneigt wie der Rest der Wand
  function inWelt(f) {
    const W = b.warp, { wx, wz, cx, cz, nx: a, nz: c, rx, rz } = b, M = [G, TN, TW, MS, WR].map(L => [...L]); b.quad = quadSchraeg; roh = true;
    if (W) { b.wx = qx * wz; b.wz = qz * wz; b.warp = (X, y, Z) => { const s = (X - px) * LX + (Z - pz) * LZ, v = (X - px) * qx + (Z - pz) * qz, d = Math.max(0, Math.abs(v) - MEHR); return W(xg + s / Q, y, zg + (v < 0 ? -d : d)); }; }
    f(); b.quad = quadG; roh = false; Object.assign(b, { warp: W, wx, wz, cx, cz, nx: a, nz: c, rx, rz }); [G, TN, TW, MS, WR].forEach((L, n) => { for (let d = 0; d < 4; d++) L[d] = M[n][d]; });
  }
  const seiteG = d => (d === 0 ? sg0 : -sg0), flucht = d => { seitenrahmen(seiteG(d)); return seiteG(d) < 0 ? 4 : 5; }, R3 = [0, 0, 0, 0]; // Seite (-1 = A, 1 = B) und Kennzahl an der gedachten Kante d
  const ashlarG = (u, y) => { const R = ashlar((u - 0.5 - OFF) * Q, y); R3[0] = R[0] / Q + 0.5 + OFF; R3[1] = R[1] / Q + 0.5 + OFF; R3[2] = R[2]; R3[3] = R[3]; return R3; };
  function endG(v, X, Z, d, S) { // Knick: Körper bis zur Gehrung, Schaden endet vorher; Stirnseite und Bruchkante: freie Ecke
    const k = S & 1 ? kG[S] : 3; if (k === 3) return { c: -1, k: -1, x: 0 }; if (!k) return { c: 0, k: 0, x: 0 }; const g = T45 / Q, a = seiteG(d) < 0, kurz = 0.5 + g * IN, lang = 0.5 - g * IN;
    return { c: a ? -g : g, k: 0, x: a ? 0 : 0.08, knie: { f: a ? kurz : lang, t: 0.5, h: a ? lang : kurz, fest: 0.25, nah: 0.15, festh: 0.25 } };
  }
  const VORN = { n: 7, o: 0.011, fest: q => q < 3, kurz: [0, 0.06, -1, 0.06], balken: [-0.15, -0.85] }, HINTEN = { ...VORN, o: -0.069, fest: q => q > 3 }; let mitteG = 1; // auf welcher Seite der Achse liegt die Kachelmitte?
  const leer = () => { }, werkzeug = K0 => ({ ...K0, ashlar: ashlarG, end: endG, quoins: leer, deckProps: leer, straight: () => false, 
    // Leute stehen in der Kachelmitte, 0,354 neben der Mauerachse: Dort bleibt der Boden bis kurz vor dem Einsturz breit genug, und dort liegen die Notbohlen immer
    tiefe: (j, d) => ((mitteG > 0) === (d === 0)) === (j === ig) && VG.stage(j) < 3 ? 0.13 : NaN,
    bohlen: d => { gleich = d >= 0; return (mitteG > 0) === (d === 0) ? VORN : HINTEN; },
    sockel: (b_, d, ring_, s0, s1, gl, gr, ...R) => { const t = seiteG(d) > 0 && w.moat[kerbe()] === 2 ? 1.05 : 0; K0.sockel(b_, d, ring_, s0, s1, gl - t, gr - t, ...R); },
    joint: (v, b_, X, Z, j, d, T_, kl, kr, ring_, lim) => { if (!kG[d]) inWelt(() => absatz(d === 1 ? sgl : -sgl, jG[d], E[(d + 3) & 3], E[(d + 1) & 3], lim)); },
    relief: (v, b_, X, Z, d, e, frei, y0, y1, lo, hi, kl, kr) => inWelt(() => { const h = flucht(d), R = RG[d]; steine(h, e, y0, y1, R.s0(IN), R.s1(IN), (kl + kr) / 2, frei && ((a, c, ya, yb) => frei(a / Q, c / Q, ya, yb))); }),
    parapet: (v, b_, X, Z, j, d) => inWelt(() => { const h = flucht(d), R = RG[d], kurz = kG[1] === 3 || kG[3] === 3, re = d === 0 ? 1 : 3, k0 = kG[(re + 2) & 3] === 3 ? () => -0.18 : R.s0, k1 = kG[re] === 3 ? () => 0.18 : R.s1; brustwehr(h, kurz ? k0 : R.s0, kurz ? k1 : R.s1, k0, k1, ton(ort(R.s0(0), 0)), ton(ort(R.s1(0), 0)), R.zin, R.zu); }),
    dressing: (v, b_, X, Z, j, d, e, ring_, st_, T_, gl, gr, cl, cr, sA, sB, lim) => inWelt(() => { const h = flucht(d), R = RG[d], a = R.s0(IN), c = R.s1(IN); if (c - a > 0.4) ivy(b, x, z, h, gl, gr, T - (e === OUTER ? 0.4 : 0.2), a, c, lim && (s => lim(s / Q))); }),
    foot: (v, b_, X, Z, d) => inWelt(() => { const h = flucht(d), R = RG[d]; fuss(h, R.s0(0.06), R.s1(0.06)); }),
  });
  let kP = 0, kQ = 0; // Art der beiden Enden
  function beschaedigt(kp, kq, jp, jq, A, B) {
    kP = kp; kQ = kq;
    if (kp === 1 || kp === 2) knie(kp, p, (p + 3) & 3, jp, A, B); if (kq === 1 || kq === 2) knie(kq, q, (p + 2) & 3, jq, A, B); // gerade Reste bleiben heil
    const vor = ax * LX + az * LZ > 0, X = Math.round((px * LX + pz * LZ) / Q) + OFF; qx = -LZ; qz = LX; const Z = Math.round((px * qx + pz * qz) / Q - 0.5) + OFF; sg0 = qx * nx + qz * nz > 0 ? 1 : -1; sgl = vor ? 1 : -1; dreh = Math.atan2(-LZ, LX); mitteG = (x + 0.5 - px) * qx + (z + 0.5 - pz) * qz; xg = X + 0.5; zg = Z + 0.5; ig = Z * NG + X;
    kG[1] = vor ? kq : kp; kG[3] = vor ? kp : kq; jG[1] = vor ? jq : jp; jG[3] = vor ? jp : jq; const ra = rand(-1, A, kq, kp, jq, jp), rb = rand(1, B, kp, kq, jp, jq); RG[0] = sg0 > 0 ? rb : ra; RG[2] = sg0 > 0 ? ra : rb;
    const tn = [], gn = []; for (let d = 0; d < 4; d++) { const s = d === 1 || d === 2 ? H : -H, v = d < 2 ? Q : -Q, P = [px + LX * s + qx * v, pz + LZ * s + qz * v]; tn.push(ton(P)); gn.push(V.ground(...P)); } // Ecken der Mauer: dieselben Muster wie bei der heilen
    for (let d = 0; d < 4; d++) { [TN[d], TW[d], MS[d], WR[d]] = tn[d]; G[d] = gn[d]; EX[d] = 0; } E[0] = sg0 > 0 ? B : A; E[2] = sg0 > 0 ? A : B; for (const d of [1, 3]) E[d] = kG[d] === 3 ? RAW : CONN;
    const wk = { [ig]: w.wk[i] }, occ = {}, moat = {}, cls = { [ig]: E[0] | E[1] << 4 | E[2] << 8 | E[3] << 12 };
    for (const d of [1, 3]) if (!kG[d]) { const j = jG[d], D = V.dia[j], a = D >> 3 & 7, c = D >> 6 & 7, her = ((d === 1) === vor ? q : p) + 2 & 3, o = (D & 7) - 1, hin = V.cls[j] >> 4 * (o === her ? o + 1 & 3 : o) & 15, g = ig + (d === 1 ? 1 : -1); wk[g] = w.wk[j]; cls[g] = (sg0 > 0 ? a : c) | (sg0 > 0 ? c : a) << 8 | hin << 4 * d; } // Nachbarstück: Kerbe und Ecke liegen dort andersherum
    for (const d of [0, 2]) { const v = (d ? -1 : 1) * (Q + 0.25), r = Math.floor(pz + qz * v) * N + Math.floor(px + qx * v), g = ig + (d ? -NG : NG); if (r !== i) { occ[g] = w.occ[r]; moat[g] = w.moat[r]; wk[g] = w.wk[r]; } } // was davor steht
    VG.cls = cls; VG.world = { wk, occ, moat }; schief = true; b.quad = quadG; b.vert = vertG; b.stone = stoneG; SG.kachel(VG, b, X, Z, ig, T, ring, st, (TN[0] + TN[1] + TN[2] + TN[3]) / 4);
    delete b.vert; delete b.stone; b.quad = quadSchraeg; b.w(0, 0, 0, 0); if (kp === 1 || kp === 2) decke(kp, p, -1, H); if (kq === 1 || kq === 2) decke(kq, q, 1, H); // Lauffläche am Knick
    delete b.quad; schief = false; b.m(0); b.w(0, 0, 0, 0); b.grain = -1;
  }
  // walls.js reicht den Bauplan der Schäden herein: bau = schaden() aus bresche-mauer.js, K0 = Werkzeuge der geraden Mauer, heil = deren fertiger Zeichner
  function mitSchaden(bau, K0, heil) { SV = heil; SG = bau(werkzeug(K0)); }

  // ---------- Holz-Erde-Wall: mauer-holz.js zeichnet dieselben Wandseiten wie an der geraden Kachel, nur in schrägen Rahmen und in echter Größe ----------
  const STELLEN = [-1.33, -1.11, -0.89, -0.67, -0.5, -0.33, -0.11, 0.11, 0.33, 0.5, 0.67, 0.89, 1.11, 1.33], QUER = [-0.265, -0.088, 0.088, 0.265]; // Pfähle der Krone an geraden Resten und an schrägen Stücken
  // Eine Seite im gestellten Rahmen. W: Ausbruch, rl, rr: Bruchkante links, rechts, eck: Knick an einem Ende
  function wall(h, e, s0, s1, k0, k1, zu, tief, W = null, rl = false, rr = false, eck = true) {
    const Z = b.stoff.schraeg; Z.achse(schief); const a = s0(0), c = s1(0), PL = ort(a, 0), PR = ort(c, 0), l = ton(PL)[0], r = ton(PR)[0], gl = V.ground(...PL), gr = V.ground(...PR), o = IN + 0.075, ka = rl ? -Z.rand() : k0(o), kc = rr ? Z.rand() : k1(o), L = [];
    const [X, Y] = ort((a + c) / 2, 0.15), j = Math.floor(Y) * N + Math.floor(X), frei = X >= 0 && Y >= 0 && X < N && Y < N && (j === i || (!w.occ[j] && w.moat[j] !== 2)), u = schief ? Math.round((px * LX + pz * LZ) / Q) : b.rx ? x : z, v = schief ? Math.round((pz * LX - px * LZ) / Q - 0.5) + 700 : b.rx ? z : x;
    for (const q of schief ? QUER : STELLEN) if (q > ka - 0.001 && q < kc + 0.001 && (q !== -0.5 || zu & 4)) L.push([q, Math.abs(q - Math.round(q)) < 0.2 ? 0 : 1]);
    Z.seite(h, { e, s0, s1, gl, gr, gs: t => gl + (gr - gl) * (t - a) / (c - a || 1), kl: l, kr: r, rl, rr, fl: false, fr: false, glatt: !eck && !rl && !rr, u, v, sg: (schief ? b.rx * LX + b.rz * LZ : b.rx || b.rz) > 0 ? 1 : -1, stuetze: ((u % 6) + 6) % 6 === 0, tief: tief > 1 ? tief : 0.12, frei, a: ka, c: kc, L }, W);
    if (e === INNER) bohlen(h, k0, k1, (l + r) / 2); fuss(h, s0(0.06), s1(0.06));
  }
  function holz(kp, kq, jp, jq, A, B) {
    const Z = b.stoff.schraeg, raw = kp === 3 || kq === 3, tn = ton([px, pz])[0], knickt = k => k === 1 || k === 2; kP = kp; kQ = kq; Z.beginne(V, b, x, z, T, ring, st, tn);
    if (knickt(kp)) knie(kp, p, (p + 3) & 3, jp, A, B); if (knickt(kq)) knie(kq, q, (p + 2) & 3, jq, A, B); b.w(0, 0, 0, 0); schief = true;
    // Ausbruch: nur an einer Seite. Stehen beide frei, dann an der Flucht nach Süden, damit sich Nachbarstücke einig sind
    const ws = A === OUTER && B === OUTER ? (nz > 0 ? 1 : -1) : A === OUTER ? -1 : B === OUTER ? 1 : 0, enden = s => (s < 0 ? [kq, kp, jq, jp] : [kp, kq, jp, jq]); let W = null;
    const nah = s => { const [kl, kr, jl, jr] = enden(ws), j = s < 0 ? jl : jr; if ((s < 0 ? kl : kr) !== 0) return -1; const D = V.dia[j], o = (D & 7) - 1, her = (s < 0) === (ws < 0) ? q + 2 & 3 : p + 2 & 3, hin = o === her ? o + 1 & 3 : o, a = D >> 3 & 7, c = D >> 6 & 7; return (ws < 0 ? c : a) === OUTER && (V.cls[j] >> 4 * hin & 15) !== RAW ? j : -1; };
    if (st && ws) { seitenrahmen(ws); Z.achse(true); const g = (V.ground(...ort(-H, 0)) + V.ground(...ort(H, 0))) / 2; W = Z.wunde(i, 8 + (b.nx > 0 ? 1 : 0) + (b.nz > 0 ? 2 : 0), T - g, !raw && ring, nah, ws < 0 ? 0.13 : 9, ws < 0 ? 9 : 0.13); } // Seite A liegt dicht an der Kachelmitte, dort steht der Schütze: Der Gang bleibt breit genug
    if (raw || W?.dp) { // Lauffläche mit Kerbe, am Knick bis zur Kachelgrenze
      const s = ws || -1, [kl, kr] = enden(s); seitenrahmen(s); Z.achse(true); b.quad = quadKnick; Z.boden(W, kl === 3 ? -Z.rand() : -H - (knickt(kl) ? 0.3 : 0), kr === 3 ? Z.rand() : H + (knickt(kr) ? 0.3 : 0), -2 * Q - IN, IN, 0); b.quad = quadSchraeg;
      if (knickt(kp)) decke(kp, p, -1, H); if (knickt(kq)) decke(kq, q, 1, H);
    } else { b.quad = quadSchraeg; decke(kp, p, -1); decke(kq, q, 1); }
    b.w(0, 0, 0, 0);
    for (const s of [-1, 1]) { const [kl, kr, jl, jr] = enden(s), e = s < 0 ? A : B, R = rand(s, e, kl, kr, jl, jr); seitenrahmen(s); wall(8 + (b.nx > 0 ? 1 : 0) + (b.nz > 0 ? 2 : 0), e, R.s0, R.s1, R.s0, R.s1, 12, s > 0 && w.moat[kerbe()] === 2 ? 1.35 : 0, s === ws ? W : null, kl === 3, kr === 3, knickt(kl) || knickt(kr)); }
    for (const [k, s, d] of [[kp, -1, p], [kq, 1, q]]) if (k === 3) { stirnrahmen(s); Z.achse(true); const g0 = V.ground(...ort(-W0, 0)), g1 = V.ground(...ort(W0, 0)); Z.bruchseite(d, () => -W0, () => W0, t => g0 + (g1 - g0) * (t / W0 + 1) / 2, T - (g0 + g1) / 2); }
    if (!kp) absatz(-1, jp, A, B); if (!kq) absatz(1, jq, B, A);
    delete b.quad; schief = false; b.m(0); b.w(0, 0, 0, 0); b.k(1); b.a(1); b.grain = -1;
  }
  // Wie quadSchraeg, nur endet die Lauffläche am Knick an der Kachelgrenze
  function quadKnick(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) { if (ay === T && by === T && cy === T && dy === T) grenze(this, ax, az, bx, bz, cx, cz, dx, dz); else quadSchraeg.call(this, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz); }

  // ---------- Palisade ----------
  function palisade(v, b_, x_, z_, i_, T_, st_) {
    lage(v, b_, x_, z_, i_, T_, st_); const A = v.dia[i] >> 3 & 7, sd = A === INNER ? 1 : -1, t = ton([px, pz]), kk = t[0] / russ; b.grain = -1; b.w(0, 0, 0, 0);
    const pfahl = (X, Z, r) => {
      const h = hash2(Math.round(X * 40), Math.round(Z * 40), 301), h2 = hash2(Math.round(X * 40), Math.round(Z * 40), 303), g = V.ground(X, Z), weg = st && h2 < (st === 1 ? 0.34 : 0.68), k = (0.86 + 0.3 * h) * kk; if (weg && h2 < (st > 1 ? 0.24 : 0.05)) return;
      b.col(h2 > 0.55 ? C.logGrey : C.log, LAY.TIMBER, C.char).k(k * 0.84, k * 0.84, k, k).a(0.55, 1).m(st > 1 ? 0.55 : 0.12 + 0.2 * (h > 0.8), 0, st > 1 ? 0.5 : 0, 0); const y1 = weg ? g + (T - g) * (0.3 + 0.45 * h) : T - 0.24 + 0.13 * (h - 0.5);
      b.log(X, g - 0.12, Z, X + 0.05 * (h2 - 0.5) * (st + 1), y1, Z + 0.05 * (h - 0.5) * (st + 1), r * (0.94 + 0.14 * h), weg ? 0.05 : 0.23, 6, st > 1 ? C.log : C.logPale); };
    for (let j = 0; j < 4; j++) { const e = -H + (j + 0.5) * Q / 4; pfahl(px + ax * e, pz + az * e, 0.092); }
    for (const d of [p, q]) { const X = x + DX[d], Z = z + DZ[d], n = V.wkAt(X, Z), D = n ? null : V.dockAt(X, Z), ueber = n > 1 ? 0.02 - IN : D ? D.pal ?? D.ext(x, z, d) : 0; for (let e = 0.09; e < ueber; e += 0.18) pfahl(x + 0.5 + DX[d] * (0.5 + e), z + 0.5 + DZ[d] * (0.5 + e), 0.092); } // bis zur Steinmauer oder zum Tor
    schief = true; b.quad = quadSchraeg; stirnrahmen(1); // zwei Riegel auf der Innenseite, mit Seil gebunden
    for (const f of [0.6, 1.5]) { if (st > 1 && f < 1) continue; const o0 = sd > 0 ? 0.085 : -0.16, y = T - f - 0.12, m = -H; b.col(C.beam, LAY.TIMBER).k(1.08 * kk).a(0.9); b.grain = 2; b.fb(o0, o0 + 0.075, y, y + 0.085, -Q, 0, 1 | 2 | 4 | 8 | 16); b.col(C.rope, LAY.WICKER).k(0.95); b.grain = -1; b.fb(o0 - 0.01, o0 + 0.085, y - 0.015, y + 0.1, m - 0.035, m + 0.035, 1 | 2 | 4 | 8 | 16); }
    const g0 = V.ground(...ort(0, -Q)), g1 = V.ground(...ort(0, 0)); for (const s of [1, -1]) { b.col(C.earth, LAY.SOIL, C.turf).k(0.95 * kk).a(0.8, 0.72).m(0.75, 0.75, 0.05, 0.05); s > 0 ? b.fq(0.36, g1 - 0.05, 0, 0.36, g0 - 0.05, -Q, 0.05, g0 + 0.2, -Q, 0.05, g1 + 0.2, 0) : b.fq(-0.36, g0 - 0.05, -Q, -0.36, g1 - 0.05, 0, -0.05, g1 + 0.2, 0, -0.05, g0 + 0.2, -Q); } b.m(0); // Erdanschüttung am Fuß
    delete b.quad; schief = false; b.grain = -1;
    if (p < 2 && st < 2) { const X = px - nx * sd * 0.62, Z = pz - nz * sd * 0.62; b.col(C.log, LAY.TIMBER).k(0.92, 0.92, 1, 1).a(0.7, 1); b.log(X, V.ground(X, Z) - 0.06, Z, px - nx * sd * 0.12, T - 0.72, pz - nz * sd * 0.12, 0.05, 0, 5); } // Strebe
    b.m(0);
  }
  return { finde, richtung, knick, kachel, palisade, mitSchaden };
}
