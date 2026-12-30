// Der Fuhrmann am Ochsenkarren. In der Rechnung ist er der Karren (js/sim/fuhre.js), hier steigt er ab, lädt mit eigenen Händen, geht beladen neben dem Ochsen her und sitzt leer auf dem Bock. Dazu der abgestellte Karren am Posten und Kuno im Stand.
// Reine Darstellung: Wo er steht, folgt aus dem laufenden Schritt und der Lage des Karrens. Auf dem Wagen liegt Stein für Stein, was geladen ist, abzüglich dessen, was er gerade in Händen hält.
import { FUHRE, HALDE, BRUCH } from '../data/gewerke.js';
import { ANIM } from '../data/kinds.js';
import { ACHSE } from '../sim/gasse.js';
import { laedt, danach, spannt, zumPostenHin, inHaenden, griffe, daneben, ochsenweg, wagenVon } from '../sim/fuhre.js';
import { werkform } from './werkstueck.js';
import { stellplatz, abladen, gleiten, amBoden } from './lagerplatz.js';
import { Herde, anfang } from './nachlauf.js';
import { MASSE } from './figures/uebergang.js';
import { B, J, NB } from './figures/rig.js';
import { hash2 } from '../core/rng.js';

const { sin, cos, min, max, abs, hypot, atan2, floor, PI } = Math, HP = PI / 2, klemm = t => max(0, min(1, t)), weich = t => { t = klemm(t); return t * t * (3 - 2 * t); }, WEISS = [1, 1, 1], _m = new Float32Array(16), NICHTS = [];
const { ab: AB, griff: G, dreh: D, auf: AUF } = FUHRE, BETT = 0.36, SITZ = -ACHSE + 0.52, BOCK = 0.20, VORN = -0.56, NEBEN = 0.52; // Ladefläche. Bock vor der Achse, so viel höher als ein Schemel. Zwischen Ochse und Kasten steigt er auf und ab, so weit neben der Mitte steht er dann
const [, SH] = BRUCH.stein, STEHT = 0.54; // so weit neben der Achse steht er beim Abladen, zwischen Rad und Stapel
const GROSS = 0.98, kuno = b => hash2(b.id, 3, 9); // Fell und Holz: derselbe Ochse im Stand, in der Deichsel und unterwegs

// Aus dem Mann wird beim Anspannen der Karren und umgekehrt (js/sim/fuhre.js). Das ist ein anderer Körper an einem anderen Ort, nichts davon wird überblendet. Der Mann selbst wird immer unter seiner eigenen Nummer gezeichnet und geht darum ohne Bruch weiter
export function umgespannt(mem, u) { const m = mem.get(u.id); if (!m || !u.job || u.u !== 'civ' || (u.kind !== 'oxcart' && m.karren !== 1)) return m; const k = u.kind === 'oxcart' ? 1 : 0; if (m.karren === undefined && m.T === -99) m.karren = k; /* eben erst ins Bild gekommen */ if ((m.karren || 0) === k) return m; const q = anfang(u, null, m.seed, false); q.karren = k; q.kutsche = m.kutsche; mem.set(u.id, q); return q; }

// Stück k der Ladung auf dem Wagen: zwei nebeneinander, drei hintereinander, dann die nächste Lage
const wagenplatz = k => [(k % 2 - 0.5) * 0.205, BETT + floor(k / 6) * (SH + 0.002), (floor(k / 2) % 3 - 1) * 0.165 - 0.03];
function ladung(view, y0, x, z, a, sf, sl, g, n, mass) {
  const c = cos(a), s = sin(a), je = g === 'iron' ? 3 : 1, teil = (name, lx, ly, lz, ry, r) => {
    const G = view.siteProp('fuhre-' + name, () => werkform(name)), q = a + ry, m = _m, X = lx * mass, Z = (lz - ACHSE) * mass, k = r * mass; m[0] = cos(q) * k; m[1] = 0; m[2] = -sin(q) * k; m[4] = 0; m[5] = k; m[6] = 0; m[8] = sin(q) * k; m[9] = 0; m[10] = cos(q) * k; m[12] = x + X * c + Z * s; m[13] = y0 + ly * mass + sf * Z + sl * X; m[14] = z - X * s + Z * c; G.putM(m, WEISS, 1, 0, hash2(lx * 90 | 0, lz * 90 | 0, 3));
  };
  if (g === 'stone') for (let k = 0; k < n; k++) { const [lx, ly, lz] = wagenplatz(k); teil('stein', lx, ly, lz, (hash2(k, 3, 7) - 0.5) * 0.12, 1); }
  else for (let k = 0; k < n * je; k++) { const h = hash2(k, 5, 1), q = k % 12; teil(k % 3 ? 'brocken' : 'brocken2', (q % 3 - 1) * 0.145 + (h - 0.5) * 0.04, BETT - 0.02 + floor(k / 12) * 0.075, (floor(q / 3) - 1.5) * 0.17, h * 6, 0.12 + 0.05 * h); }
}

// Was er auf den Armen hat: dieselben Stücke wie auf Halde und Wagen. Sie liegen dort, wo die Figur ihre Hände wirklich hat (Weiche in figures/uebergang.js merkt sich die gezeigte Haltung). Vier Steine, mit der Zunft der Fuhrleute sechs
const _h = new Float32Array(NB * 12), arme = (g, n) => (g === 'iron' ? Array.from({ length: min(13, n * 3) }, (_, k) => { const e = k < 6 ? 0 : k < 10 ? 1 : 2, i = k - [0, 6, 10][e], b = [3, 2, 3][e]; return [(i % b - (b - 1) / 2) * 0.095, -0.05 + e * 0.066, 0.07 + (floor(i / b) - (e < 2 ? 0.5 : 0)) * 0.09, k * 2.4]; })
  : Array.from({ length: min(8, n) }, (_, k) => { const tief = n > 4 ? floor(k / 2) % 2 : 0, lage = floor(k / (n > 4 ? 4 : 2)); return [k === n - 1 && n % 2 ? 0 : (k % 2 - 0.5) * 0.186, -0.045 + lage * 0.097, 0.066 - 0.006 * lage + tief * 0.146, 0]; }));
const kraxenplatz = n => Array.from({ length: min(4, n) }, (_, k) => [(k % 2 - 0.5) * 0.012, 0.559 + 0.083 * k, -0.168, 0]); // auf der Trage der Kraxe, wo LOADS.stone seine vier hat
// wo: 'arm' oder 'kraxe'. Rückgabe: k => [x, y, z, Drehung] in der Welt, für den Augenblick, in dem er sie loslässt
export function last(stage, id, wo, g, n) {
  const W = stage.figs?.weiche, s = W && stage.figs.slot.get(id); if (s === undefined || !W) return null; const k = s * 2, P = W.T[k]?.P || W.hole(W.la[k], W.lb[k], W.lm[k], _h), arm = wo === 'arm', o = (arm ? B.HND : B.X3) * 12, G = arm && J[B.HND] || [0, 0, 0], q = W.lg[k], c = cos(W.lw[k]) * q, S = sin(W.lw[k]) * q, view = stage.buildings, ort = [], je = g === 'iron' ? 3 : 1;
  const welt = (x, y, z, t) => { const X = P[o] * x + P[o + 1] * y + P[o + 2] * z + (t ? P[o + 3] : 0), Y = P[o + 4] * x + P[o + 5] * y + P[o + 6] * z + (t ? P[o + 7] : 0), Z = P[o + 8] * x + P[o + 9] * y + P[o + 10] * z + (t ? P[o + 11] : 0); return [X * c + Z * S, Y * q, Z * c - X * S]; };
  (arm ? arme(g, n) : g === 'iron' ? Array.from({ length: min(9, n * 3) }, (_, k) => [(k % 3 - 1) * 0.055, 0.56 + floor(k / 3) * 0.06, -0.165 + (k % 2 - 0.5) * 0.06, k * 2.4]) : kraxenplatz(n)).forEach(([x, y, z, ry], i) => { const m = _m, r = g === 'iron' ? 0.13 + 0.012 * (i % 3) : 1, h = arm || g === 'iron' ? r : 0.87, a = welt(cos(ry) * r, 0, -sin(ry) * r), b = welt(0, h, 0), d = welt(sin(ry) * r, 0, cos(ry) * r), p = welt(G[0] + x, G[1] + y, G[2] + z, 1), name = g === 'iron' ? (i % 3 ? 'brocken' : 'brocken2') : 'stein'; for (let j = 0; j < 3; j++) { m[j] = a[j]; m[4 + j] = b[j]; m[8 + j] = d[j]; } m[12] = W.lx[k] + p[0]; m[13] = W.ly[k] + p[1]; m[14] = W.lz[k] + p[2]; if (i % je === 0) ort.push([m[12], m[13], m[14], W.lw[k] + ry]); view.siteProp('fuhre-' + name, () => werkform(name)).putM(m, WEISS, 1, 0, hash2(i, 5, 3)); });
  return ort.length ? k => ort[min(k, ort.length - 1)] : null;
}

// Wohin lädt er? Mitte und halbe Breite von Halde oder Lager, vom Wagen aus gesehen, dazu der Platz an der Halde, von dem aus er zugreift
function ziel(w, u, o, ax, az) {
  if (o.laden) { const b = w.bld(o.ziel), H = b && HALDE[b.t]; if (!H?.mitte) return null; const [x, z] = w.toWorld(b, ...H.mitte); const L = (H.lade || []).map(p => w.toWorld(b, ...p)).sort((p, q) => hypot(p[0] - ax, p[1] - az) - hypot(q[0] - ax, q[1] - az)); return [x, z, H.r, L[0]]; }
  let best = null, bd = 9; for (const s of w.stores(u.pl, 'stock')) { const x = max(s.x + 0.45, min(s.x + s.w - 0.45, ax)), z = max(s.z + 0.45, min(s.z + s.d - 0.45, az)), d = hypot(x - ax, z - az); if (d < bd) { bd = d; best = [x, z, 0.35, null, s, ...(abs(x - ax) > abs(z - az) ? [Math.sign(x - ax), 0] : [0, Math.sign(z - az)])]; } } return best; // zuletzt: Richtung ins Lager
}
// Punkt nach f (0 bis 1) auf einem Streckenzug
function entlang(P, f) { let l = 0; const S = P.slice(1).map((p, i) => { const d = hypot(p[0] - P[i][0], p[1] - P[i][1]); l += d; return d; }); let d = klemm(f) * l; for (let i = 0; i < S.length; i++) { if (d <= S[i] || i === S.length - 1) { const k = S[i] > 1e-6 ? min(1, d / S[i]) : 1; return [P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k, atan2(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])]; } d -= S[i]; } return [...P[0], 0]; }

// Wich der Karren vor dem Halt jemandem aus, steht er bis zu einer Viertelkachel neben seiner Spur. Der Platz an der Halde rückt dann so weit zur Seite, dass der Mann neben den Rädern steht und nicht darin
const BREIT = 0.42, LANG = 0.56; // Kasten samt Rädern und halbem Mann, von der Achse aus
const neben = ([x, z], A, s, c) => { const q = (x - A[0]) * c - (z - A[1]) * s, l = (x - A[0]) * s + (z - A[1]) * c, d = abs(l) < LANG && abs(q) < BREIT ? (q < 0 ? -1 : 1) * BREIT - q : 0; return [x + d * c, z - d * s]; };

// Zeichnet den Mann und die Ladung und bereitet o für den Karren vor, den die Bühne gleich danach zeichnet
export function fuhrmann(stage, w, u, m, T, add, o) {
  const K = stage.kutscher ||= new Herde(), Q = m.kutsche ||= {}, a = m.yaw, s = sin(a), c = cos(a), mass = GROSS, dabei = laedt(u), SP = spannt(u), A = [m.x - s * ACHSE * mass, m.z - c * ACHSE * mass], P = dabei && ziel(w, u, dabei, ...A), laden = !!dabei?.laden, weiter = danach(u), ort = (seit, vor) => [m.x + seit * c + vor * s, m.z - seit * s + vor * c];
  const post = w.bld(u.job), e0 = dabei ? dabei.e + (T - w.t) : 0, e = dabei?.halt && e0 < AB ? max(0, e0 - 1) * AB / (AB - 1) : e0; /* wartet er, bis der Platz frei ist, bleibt er so lange sitzen */ let held = 0, an = 'idle', blick = a, x, z, y = 0, tief = 0.1, sitzt = false, trage = false, starr = 0;
  // Beladen geht er neben dem Ochsen, auf der Seite, auf der er lädt. Liegt das Lager auf der anderen, lässt er sich beizeiten zurückfallen und geht hinter dem Wagen herum
  const nun = P || (weiter && ziel(w, u, weiter, ...A)), nah = nun && hypot(nun[0] - m.x, nun[1] - m.z) < 9; if (nah) Q.soll = (nun[0] - A[0]) * c - (nun[1] - A[1]) * s < 0 ? -1 : 1; const heim = post && zumPostenHin(u, m); if (heim) Q.soll = daneben(w, post, heim).s;
  const frisch = !(T - Q.T < 5 && T >= Q.T), dT = min(3, max(0, T - (Q.T ?? T))); Q.T = T; Q.w = Q.w === undefined || frisch || !u.carry || laden || e > AB ? Q.soll || 1 : dabei ? Q.w : Q.w + max(-0.045 * dT, min(0.045 * dT, (Q.soll || 1) - Q.w)); const q = abs(Q.w), hinter = min(1, (1 - q) / 0.55), links = ort(Math.sign(Q.w) * 0.50 * min(1, q / 0.45), -0.16 - 2.15 * hinter), bock = ort(0, SITZ * mass), seite = Q.soll || 1, unten = ort(seite * NEBEN, VORN);
  // Auf den Bock und herunter, f: 0 sitzt, 1 steht daneben. Erst dreht er sich zur Seite, dann rutscht er vom Brett
  const steigt = f => { const k = weich((f - 0.25) / 0.75); x = bock[0] + (unten[0] - bock[0]) * k; z = bock[1] + (unten[1] - bock[1]) * k; y = BOCK * (1 - weich((f - 0.3) / 0.6)); blick = a + seite * HP * weich(f / 0.5); an = f < 0.35 ? 'sit' : 'walk'; starr = f < 0.35 ? 1 : 0; };
  const herunter = (e, wohin, n) => { const h = 4; if (u.carry && !laden) { [x, z, blick] = entlang([links, ...(hinter > 0.1 && Q.w * seite < 0 ? [ort(-seite * 0.42, -1.86)] : []), ...(hinter > 0.1 ? [ort(seite * 0.62, -1.78)] : []), wohin], klemm(e / n)); an = 'walk'; } else if (e < h) steigt(e / h); else { [x, z, blick] = entlang([unten, wohin], klemm((e - h) / (n - h))); an = 'walk'; } };
  const hinauf = (e, von, n) => { const h = 4; if (u.carry) { [x, z, blick] = entlang([von, links], klemm(e / n)); an = 'walk'; } else if (e > n - h) steigt((n - e) / h); else { [x, z, blick] = entlang([von, unten], klemm(e / (n - h))); an = 'walk'; } };
  if (P && hypot(P[0] - A[0], P[1] - A[1]) < 2.9) {
    const GR = [griffe(0, dabei.n, dabei.z), griffe(1, dabei.n, dabei.z)], GN = GR[0].length, je = 2 * (G + D), fertig = AB + GN * je - D, i = e < AB ? -1 : e >= fertig ? GN : floor((e - AB) / je), t = i < 0 ? 0 : (e - AB) - i * je;
    // Am Lager sucht er sich bei jedem Griff den Platz: Der begonnene Stapel vor ihm wächst, sonst beginnt er einen
    if (!laden && u.carry && i < GN && Q.platz !== i) { Q.platz = i; const [nx, nz] = [P[5], P[6]], S = Q.stapel = stellplatz(stage.buildings, w, u.pl, u.carry, P[4], A[0] + nx * STEHT, A[1] + nz * STEHT, nx, nz, 1.3, inHaenden(u, dabei, max(0, i))), p = S?.p, v = p ? (p[0] - A[0]) * nz * nz + (p[1] - A[1]) * nx * nx : 0, weit = !S ? STEHT : max(STEHT, min(S.unten || S.halb ? (p[0] - A[0]) * nx + (p[1] - A[1]) * nz - 0.47 : 0, S.halb && !S.unten ? (S.mitte[0] - A[0]) * nx + (S.mitte[1] - A[1]) * nz - S.halb - 0.15 : 9)); Q.steht = [A[0] + nx * weit + v * nz * nz, A[1] + nz * weit + v * nx * nx]; /* bis vor das nächste Stück, zum hinteren einen Schritt ins Lager hinein */ Q.lang = i < 0 || Q.lang === undefined ? Q.steht : Q.lang; }
    const halde = P[3] && neben(P[3], A, s, c) || Q.steht || [A[0], A[1]], zu = P[3] || Q.lang || P, sx = (zu[0] - A[0]) * c - (zu[1] - A[1]) * s < 0 ? -1 : 1, lang = max(-0.42, min(0.42, (zu[0] - A[0]) * s + (zu[1] - A[1]) * c)), wagen = ort(sx * (laden ? 0.60 : STEHT + 0.02), lang - ACHSE * mass); // er steht neben dem Rad, so weit vorn oder hinten, wie es am nächsten liegt
    const von = laden ? halde : wagen, nach = laden ? wagen : halde, zurHalde = laden ? atan2(P[0] - halde[0], P[1] - halde[1]) : atan2(P[5], P[6]), zumWagen = a - sx * HP, bV = laden ? zurHalde : zumWagen, bN = laden ? zumWagen : zurHalde;
    if (i === -1) herunter(e, von, AB); else if (i === GN) { // Was an Zeit übrig ist: Er klopft Kuno den Hals, streckt sich und zurrt die Ladung nach
      const los = dabei.n - AUF, P = los - fertig, r = e - fertig, hals = ort(sx * 0.5, 0.1), h = P < 14 ? [[0, nach, bN, 'idle']] : [[0, hals, zumWagen, 'griff'], ...(P > 46 ? [[36, hals, a + sx * 0.5, 'strecken']] : []), ...(P > 76 ? [[60, wagen, zumWagen, 'griff']] : [])], k = max(0, h.findLastIndex(q => r >= q[0])), [t0, zu, bl, tut] = h[k], her = k ? h[k - 1][1] : nach, l = min(8, 2 + hypot(zu[0] - her[0], zu[1] - her[1]) * 5), v = her === zu ? 1 : klemm((r - t0) / l);
      if (r >= los - fertig) hinauf(e - los, h.at(-1)[1], AUF); else { [x, z, blick] = entlang([her, zu], v); if (v >= 1) blick = bl; an = v < 1 ? 'walk' : tut; tief = 0.45; }
    }
    else { // aufheben, umdrehen, absetzen, zurück
      const f = klemm((t - G) / D), h = klemm((t - 2 * G - D) / D); x = von[0] + (nach[0] - von[0]) * (f - h); z = von[1] + (nach[1] - von[1]) * (f - h); const hebt = t < G, legt = t >= G + D && t < 2 * G + D; an = hebt ? 'heb' : legt ? 'setz' : 'walk'; blick = t < G + D / 3 || t >= 2 * G + D * 4 / 3 ? bV : bN;
      // Die Last wechselt genau in dem Takt, in dem gebucht wird (griffe in js/sim/fuhre.js)
      trage = e >= GR[0][i] && e < GR[1][i]; if (trage) held = inHaenden(u, dabei, i); trage &&= held > 0;
      tief = hebt !== laden || (legt && !laden && Q.stapel && !Q.stapel.unten) ? 0.45 : 0.1; // auf den Wagen und auf den halbhohen Stapel legt er im Stehen
      if (!laden && trage && !Q.wurf) { const n0 = u.cn, S = Q.stapel; Q.wurf = abladen({ w, g: u.carry, n: held, S: S && { ...S }, gebucht: () => u.cn < n0 || !u.carry }); }
      if (Q.wurf && !trage) { const X = x + sin(bN) * 0.3, Z = z + cos(bN) * 0.3, q = Q.wurf; q.t = T; q.von = q.S && Q.hand || amBoden(X, w.hAt(X, Z) + 0.06, Z, bN); Q.wurf = null; }
    }
  } else if (SP?.auf) { const N0 = daneben(w, post, { x: m.x, z: m.z, a }), f = SP.seit + (T - w.t); if (SP.an) hinauf(f, [N0.x, N0.z], AUF); else herunter(f, [N0.x, N0.z], AB); }
  else if (u.carry) { [x, z] = links; an = hypot(m.vx, m.vz) > 0.12 ? 'walk' : 'idle'; }
  else sitzt = true;
  if (sitzt) { [x, z] = bock; y = BOCK; an = 'sit'; starr = 1; } if (!dabei) { Q.platz = Q.lang = Q.steht = undefined; Q.wurf = null; }
  const H = (x, z) => w.hAt(x, z), sf = (H(m.x + s * 0.85, m.z + c * 0.85) - H(m.x - s * 0.85, m.z - c * 0.85)) / 1.7, sl = (H(m.x + c * 0.42, m.z - s * 0.42) - H(m.x - c * 0.42, m.z + s * 0.42)) / 0.85;
  { const g = u.carry || (laden && w.bld(dabei.ziel)?.t === 'ironmine' ? 'iron' : 'stone'), art0 = 'steine', boden = y > 0 ? m.y + sf * SITZ * min(1, y / BOCK) + y : H(x, z);
    const k = K.tier(u.id, x, boden, z, blick, T, MASSE.mensch); if (starr) { /* am Wagen fest, was der Körper noch zurücklag, holt er dabei auf */ if (!Q.sitzt) Q.rest = [k.x - x, k.z - z]; const r = Math.exp(-0.45 * dT), R = Q.rest; R[0] *= r; R[1] *= r; k.x = x + R[0]; k.z = z + R[1]; k.y = boden; k.vx = m.vx; k.vz = m.vz; if (sitzt) k.yaw = a; } else if (y > 0) k.y = max(k.y, H(k.x, k.z)); Q.sitzt = starr; const v = hypot(k.vx, k.vz), art = an === 'walk' && v < 0.12 ? 'idle' : an, alt = [o.carry, o.rx, o.rz, o.ry, o.schwung];
    o.carry = trage ? art0 : null; o.trage = an === 'heb' || an === 'setz' ? art0 : null; o.tief = tief; o.bleibt = 0; o.fest = 1; o.lang = 0; o.wz = NICHTS; o.id = u.id; o.rx = o.rz = o.ry = o.schwung = 0; o.allein = 0;
    add('carter', k.x, k.y, k.z, k.yaw, ANIM[trage && art === 'walk' ? 'carry' : art], K.zeige(k, art, T), o); Q.hand = held ? last(stage, u.id, 'arm', g, held) : Q.hand; [o.carry, o.rx, o.rz, o.ry, o.schwung] = alt; o.trage = o.wz = null; o.fest = 0; }
  K.raeume(T);
  if (u.carry === 'stone' || u.carry === 'iron') { ladung(stage.buildings, m.y, m.x, m.z, a, sf, sl, u.carry, max(0, Math.round(u.cn - held)), mass); o.carry = null; }
  o.allein = 1; o.scale = mass; o.id = 6e6 + u.id; if (post) o.seed = kuno(post);
}

// Höhe des Bodens unter dem Karren, längs und quer geneigt
const liegt = (w, W) => { const H = (x, z) => w.hAt(x, z), s = sin(W.a), c = cos(W.a); return [H(W.x, W.z), (H(W.x + s * 0.85, W.z + c * 0.85) - H(W.x - s * 0.85, W.z - c * 0.85)) / 1.7, (H(W.x + c * 0.42, W.z - s * 0.42) - H(W.x - c * 0.42, W.z + s * 0.42)) / 0.85]; };
// Der Posten: Karren auf der Deichselstütze, Kuno unter dem Strohdach. Beim An- und Ausspannen geht er dazwischen hin und her
export function posten(stage, add, w, T) {
  gleiten(stage.buildings, w, T); const K = stage.kutscher ||= new Herde();
  for (const b of w.blds) if (b.wagen?.o) { const W = b.wagen, [y, sf, sl] = liegt(w, W); add('oxcart', W.x, y, W.z, W.a, ANIM.idle, T / 10, { seed: kuno(b), scale: GROSS, id: 7e6 + b.id, allein: 1 }); if (W.g) ladung(stage.buildings, y, W.x, W.z, W.a, sf, sl, W.g, W.n, GROSS); } // bei Alarm verlassen, oft weit weg vom Posten
  for (const b of stage.buildings.vis) {
    if (b.t !== 'oxpost' || b.pl < 0 || !(b.prog >= 1) || b.wagen?.o) continue;
    let q = null, hatKarren = false;
    if (b.ws) for (let i = 0; i < b.ws.length; i++) {
      const u = w.unit(b.ws[i]); if (!u) continue;
      if (u.kind === 'oxcart') { hatKarren = true; break; }
      q ||= spannt(u);
    }
    if (hatKarren) continue;
    const W = wagenVon(w, b), [y, sf, sl] = liegt(w, W), seed = kuno(b), mass = GROSS, H = (x, z) => w.hAt(x, z); add('karren', W.x, y, W.z, W.a, ANIM.idle, 0, { seed, scale: mass }); if (W.g) ladung(stage.buildings, y, W.x, W.z, W.a, sf, sl, W.g, W.n, mass);
    const navV = w.nav?.stand; let C = b._oxweg;
    if (!C || C.wx !== W.x || C.wz !== W.z || C.ver !== navV) {
      const O = ochsenweg(w, b, W), n = O.length - 1, L = new Float64Array(n); let l = 0;
      for (let i = 0; i < n; i++) { const d = hypot(O[i + 1][0] - O[i][0], O[i + 1][1] - O[i][1]); L[i] = d; l += d; }
      C = b._oxweg = { wx: W.x, wz: W.z, ver: navV, O, L, l };
    }
    const { O, L, l } = C, n = O.length - 1;
    // Vom Stand aus gemessen: so weit ist er. An den beiden Enden des Wegs lässt er sich Zeit
    let d = 0; if (q) { const f = klemm((q.geht + T - w.t - (q.an ? 3 : 5)) / max(1, q.lang - 12)); d = l * (q.an ? f : 1 - f); } let i = 0, r = d; while (i < n - 1 && r > L[i]) r -= L[i++]; const f = L[i] > 1e-6 ? klemm(r / L[i]) : 1, x = O[i][0] + (O[i + 1][0] - O[i][0]) * f, z = O[i][1] + (O[i + 1][1] - O[i][1]) * f;
    const vor = atan2(O[i + 1][0] - O[i][0], O[i + 1][1] - O[i][1]) + (q && !q.an ? PI : 0), a = !q || i === 0 ? O[0][2] : i === n - 1 ? W.a : q.an ? (i === n - 2 && r > L[i] - 0.35 ? W.a : vor) : (i === 1 && r < 0.35 ? O[0][2] : vor), k = K.tier(-b.id, x, H(x, z), z, a, T, MASSE.vieh), v = hypot(k.vx, k.vz), an = v > 0.1 || abs(k.vd) > 0.25 ? 'walk' : q || hash2(b.id, floor(T / 90), 2) >= 0.6 ? 'idle' : 'eat';
    add('ox', k.x, k.y, k.z, k.yaw, ANIM[an], K.zeige(k, an, T), { seed, scale: mass, id: 7e6 + b.id });
  }
}
