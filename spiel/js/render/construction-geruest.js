// Was die Bauleute aufstellen und wieder wegräumen: Schnurgerüst zum Abstecken und Stangengerüste an den Wänden, die gerade hochgezogen werden. Dazu die Werkliste für die Leute.
// Beides entsteht im selben Netz wie der Bau (baurang.js): Jede Etage kommt, wenn die Wand sie braucht, und geht von oben nach unten, wenn das Haus fertig und der Letzte abgestiegen ist (nachbau in buildings.js).
import { LAY, lin } from './kit.js';
import { BUILD_SLOPE } from '../data/terrain.js';

const { abs, min, max, round, floor, ceil, hypot, PI } = Math;
const STANGE = { c: lin('#946842'), lay: LAY.TIMBER, gerade: 1, u0: 0.3 }, BRETT = { c: lin('#b48a58'), lay: LAY.PLANKS, u0: 0.2 }, SCHNUR = { c: lin('#c9b48a'), lay: LAY.PLAIN, gerade: 1, u0: 0 };
const TIEF = 0.3; // Breite des Laufbretts
export const KOPF = 1.1; // so viel Luft bleibt über jedem Laufbrett bis zum nächsten
// Baustand über 1: Das Haus ist fertig und wird schon als fertiges Netz gezeichnet, vom Baunetz steht nur noch das Gerüst. Zwischen ABBAU und 2 kommt es Etage um Etage herunter
export const ABBAU = 1.08; const ABBAU_ZEIT = 0.35;

// Pflöcke und Schnüre um die künftigen Mauern. Steht schon, bevor die erste Fuhre kommt
export function schnurgeruest(m, K) {
  if (!K.length) return; const x0 = min(...K.map(k => k.x0)) - 0.12, x1 = max(...K.map(k => k.x1)) + 0.12, z0 = min(...K.map(k => k.z0)) - 0.12, z1 = max(...K.map(k => k.z1)) + 0.12, P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], o = { t: -1, ende: 0.1, frei: 1, mode: 0 };
  P.forEach(([x, z], i) => { const [a, b] = P[(i + 1) % 4]; m._extra('schnur', o, () => { m.beam(x, -BUILD_SLOPE, z, x, 0.3, z, 0.055, STANGE); m.beam(x, 0.24, z, a, 0.24, b, 0.016, SCHNUR); }); });
}

// Vorarbeit, solange die erste Fuhre unterwegs ist: Der Mutterboden geht Feld um Feld weg, dann wird rundum der Fundamentgraben ausgehoben, der Aushub liegt innen daneben. Kommt das Mauerwerk, ist der Graben verfüllt
const GRUND = { c: lin('#5f4c36'), lay: LAY.SOIL, u0: 0.15 }, GRABEN = { c: lin('#2b2018'), lay: LAY.SOIL, u0: 0.4 }, AUSHUB = { c: lin('#7a6143'), lay: LAY.SOIL, nu: 6, nv: 4, noise: 0.35 };
export function grube(m, K) {
  const zu = (a, b, s) => Math.abs(((a * 12.9898 + b * 78.233) * 43758.5453) % 1) * s, bau = K.filter(k => (k.y0 ?? 0) < 1.2 && k.x1 - k.x0 > 0.6 && k.z1 - k.z0 > 0.6).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0)).slice(0, 4), L = [], o = { gewerk: 'boden', mode: 0, ende: 0.105 };
  for (const k of bau) {
    const nx = max(1, round((k.x1 - k.x0) / 0.8)), nz = max(1, round((k.z1 - k.z0) / 0.8)), fx = (k.x1 - k.x0) / nx, fz = (k.z1 - k.z0) / nz; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = k.x0 + (j % 2 ? nx - 1 - i + 0.5 : i + 0.5) * fx, z = k.z0 + (j + 0.5) * fz; L.push([0, () => m.box(x, -0.02, z, fx + 0.03, 0.035 + zu(i, j, 0.012), fz + 0.03, GRUND)]); }
    if (k.zelt) continue; // Zelte und Buden brauchen kein Fundament
    const seite = (ax, az, bx, bz, qx, qz) => { const l = hypot(bx - ax, bz - az), n = max(1, round(l / 0.5)), dx = (bx - ax) / l, dz = (bz - az) / l; for (let i = 0; i < n; i++) { const s = (i + 0.5) * l / n, x = ax + dx * s, z = az + dz * s, w = l / n + 0.02; L.push([1, () => { m.box(x, 0, z, dx ? w : 0.30, 0.036, dx ? 0.30 : w, GRABEN); for (let j = 0; j < 3; j++) { const q = (j - 1) * w * 0.36 + zu(i, j, 0.05), r = 0.13 + zu(j, i + s, 0.05); m.push(); m.move(x + dx * q + qx * (0.27 + zu(j, s, 0.05)), 0.01, z + dz * q + qz * (0.27 + zu(j, s, 0.05))); m.scale(dx ? 1.25 : 1, 0.42 + zu(s, j, 0.3), dx ? 1 : 1.25); m.blob(0, 0, 0, r, AUSHUB); m.pop(); } }]); } };
    seite(k.x0, k.z1 - 0.1, k.x1, k.z1 - 0.1, 0, -1); seite(k.x1 - 0.1, k.z1, k.x1 - 0.1, k.z0, -1, 0); seite(k.x1, k.z0 + 0.1, k.x0, k.z0 + 0.1, 0, 1); seite(k.x0 + 0.1, k.z0, k.x0 + 0.1, k.z1, 1, 0);
  }
  for (const r of [0, 1]) { const T = L.filter(q => q[0] === r); T.forEach(([, fn], i) => m._extra('grube', { ...o, t: r ? 0.014 + 0.029 * i / T.length : 0.001 + 0.013 * i / T.length }, fn)); }
}

// Gibt die Laufbretter zurück: Mitte der Wand (x, z), Richtung nach draußen (gx, gz), Höhe y, halbe Länge X, s0 bis s1 = davon begehbar (ein Eckturm nimmt Platz weg), Abstand der Innen- und Außenkante von der Wand, Rang von/bis, seite = Nummer der Gerüstseite. platte: kein Brett, sondern die Wehrplatte darüber, auf die die Leiter dieser Seite führt. Darauf arbeiten die Leute (construction-gewerke.js), ihre Leiter stellen sie selbst
export function geruest(m, { koerper, daecher, E, T, w = 99, d = 99 }) {
  let seiten = 0; const decks = [], SEITEN = [[0, 1], [1, 0], [-1, 0], [0, -1]], kante = (K, gx, gz) => (gx ? (gx > 0 ? K.x1 : -K.x0) : gz > 0 ? K.z1 : -K.z0), boden = K => K.y0 <= (K.y1 > 3 ? 0.95 : 0.42);
  // Aufgesetzte Geschosse: Steht ein Baukörper auf einem anderen und nur wenig zurück, führt dasselbe Gerüst an ihm weiter
  const auf = K => koerper.filter(q => q !== K && !boden(q) && q.y0 > K.y1 - 0.8 && q.y0 < K.y1 + 0.6 && q.x0 > K.x0 - 0.3 && q.x1 < K.x1 + 0.3 && q.z0 > K.z0 - 0.3 && q.z1 < K.z1 + 0.3 && q.x1 - q.x0 > 1.4 && q.z1 - q.z0 > 1.4).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0];
  for (const K of koerper) {
    if (K.y1 < 1.05 || !boden(K) || (K.x1 - K.x0) * (K.z1 - K.z0) < 1.4) continue; const turm = [K]; for (let q = auf(K); q && turm.length < 4; q = auf(q)) turm.push(q); const hoch = turm.at(-1).y1, stufe = hoch > 3 ? 1.15 : KOPF; // so weit, wie einer vom Brett aus mauern kann
    const dach = daecher.filter(R => R.x0 < K.x1 && R.x1 > K.x0 && R.z0 < K.z1 && R.z1 > K.z0 && R.y1 > K.y1 - 0.2), schluss = max(T(hoch) + 0.03, ...dach.map(R => R.zu)), fest = E.filter(e => e.t !== undefined && e.t < schluss && !e.weg && e.y1 > 0.7 && e.art !== 'sparren' && e.art !== 'innen' && e.fl > 0.05);
    for (const [gx, gz] of SEITEN) {
      const lang = gx ? K.z1 - K.z0 : K.x1 - K.x0, rand = kante(K, gx, gz), platz = (gx ? w : d) / 2 - 0.03, luft = platz - rand; if (lang < 1.4) continue;
      // Was an der Wand klebt, drückt das Gerüst nach außen. Steht dort ein anderer Bauteil, bleibt die Seite frei, kragt er erst weiter oben aus, endet das Gerüst darunter. Rückgabe: Abstand von der Wand und Höhe, bis zu der Platz ist, oder null
      const frei = B => { const R = kante(B, gx, gz); let vor = 0.05, deckel = 99; for (const e of fest) {
        const a = gx ? (gx > 0 ? e.x1 : -e.x0) : gz > 0 ? e.z1 : -e.z0, b = gx ? (gx > 0 ? e.x0 : -e.x1) : gz > 0 ? e.z0 : -e.z1, q0 = gx ? e.z0 : e.x0, q1 = gx ? e.z1 : e.x1, m0 = gx ? B.z0 : B.x0, m1 = gx ? B.z1 : B.x1; if (a < R + 0.03 || b > R + 0.5 || q1 < m0 + 0.1 || q0 > m1 - 0.1 || e.y0 > B.y1 - 0.3 || B !== K && e.y1 < B.y0 + 0.3) continue;
        if (a < (B === K ? R : max(R, rand)) + 0.4) vor = max(vor, a - R + 0.05); else if (e.y0 > max(2.4, B.y0 + 0.6)) deckel = min(deckel, e.y0); else return null;
      } return { vor, deckel, R }; };
      const F = frei(K); if (!F || luft < (hoch > 3.6 ? -0.15 : 0.1) || F.vor + 0.16 > max(luft, 0.56)) continue; const tiefe = min(TIEF, max(0.2, luft - F.vor)), mx = gx ? gx * rand : (K.x0 + K.x1) / 2, mz = gx ? (K.z0 + K.z1) / 2 : gz * rand, aussen = F.vor + tiefe;
      // Etagen von unten nach oben: [Höhe, Innenkante, Rang der Wand davor]
      const nr = ++seiten, L = [], krone = B => max(B.y1, ...fest.filter(e => e.y0 < B.y1 + 0.5 && e.y1 < B.y1 + 1.7 && e.cx > B.x0 - 0.4 && e.cx < B.x1 + 0.4 && e.cz > B.z0 - 0.4 && e.cz < B.z1 + 0.4 && MAUER.has(e.lay)).map(e => e.y1)); // Zinnen gehören dazu
      // Wie weit steht auf dieser Höhe etwas vor? Bis dorthin reicht das Brett, oben im eingezogenen Geschoss also weiter nach innen als am Sockel
      // Ein Treppenturm an der Ecke zählt nicht als Wand: Er nimmt dem Brett nur dort Platz weg, wo er steht (s0, s1)
      const halb = lang / 2, wand = (y, h = 0.3) => {
        const N = []; for (const e of fest) { if (e.y1 < y - 0.1 || e.y0 > y + h) continue; const a = (gx ? (gx > 0 ? e.x1 : -e.x0) : gz > 0 ? e.z1 : -e.z0) - rand, m0 = gx ? K.z0 + halb : K.x0 + halb, u = (gx ? e.z0 : e.x0) - m0, v = (gx ? e.z1 : e.x1) - m0; if (a < 0.6 && a > -1 && v > 0.1 - halb && u < halb - 0.1) N.push([a, u, v]); }
        const mitte = N.filter(q => q[1] < 0.2 && q[2] > -0.2), v = mitte.length ? max(...mitte.map(q => q[0])) : N.length ? max(...N.map(q => q[0])) : 0; let s0 = -halb, s1 = halb; if (mitte.length && hoch > 3.6) for (const q of N) if (q[0] > v + 0.14 && q[2] - q[1] > 0.5) { if (q[1] > 0) s1 = min(s1, q[1] - 0.1); else if (q[2] < 0) s0 = max(s0, q[2] + 0.1); } return { v: s1 - s0 > 1 ? v : max(...N.map(q => q[0])), s0: s1 - s0 > 1 ? s0 : -halb, s1: s1 - s0 > 1 ? s1 : halb };
      };
      let y = 0.62; for (const B of turm) { const Q = B === K ? F : frei(B); if (!Q || rand - Q.R > 0.75 || Q.vor > rand - Q.R + F.vor + 0.12) break; if (B !== K) y = max(y - stufe + KOPF, B.y0 + 0.02); for (let erste = true, H = hoch > 3.6 ? krone(B) : B.y1; erste || y < H - 0.6; y += stufe, erste = false) { if (y + 0.8 > min(F.deckel, Q.deckel)) break; const W = wand(y), innen = max(W.v + 0.045, -0.75); if (aussen - innen > 0.17) L.push([y, innen, B, W]); } if (min(F.deckel, Q.deckel) < 99) break; }
      const n = L.length; if (!n) continue;
      // Bei Keilen und Schrägen läuft die Mauer vom Gerüst weg: Es steht nur, wo wirklich Wand dahinter ist
      const X = lang / 2 + (luft > 0.3 ? 0.08 : -0.04), da = []; for (let i = 0; i <= 12; i++) {
        const u = (gx ? K.z0 : K.x0) + lang * (0.03 + 0.94 * i / 12); let v = -9; for (const e of K.waende) for (const t of e.tri) for (let k = 0; k < 9; k += 3) { const o = t * 9 + k, p = t * 9 + (k + 3) % 9, ua = gx ? m.pos[o + 2] : m.pos[o], ub = gx ? m.pos[p + 2] : m.pos[p]; if ((ua - u) * (ub - u) > 0 || abs(ua - ub) < 1e-5) continue; const f = (u - ua) / (ub - ua), a = gx ? (m.pos[o] + (m.pos[p] - m.pos[o]) * f) * gx : (m.pos[o + 2] + (m.pos[p + 2] - m.pos[o + 2]) * f) * gz; if (a > v) v = a; }
        da.push(v > rand - 0.62);
      }
      let g0 = 0, g1 = 12; if (da.some(q => q)) { while (!da[g0]) g0++; while (!da[g1]) g1--; } const eng = (g0 > 2 || g1 < 10) && !(g0 > 2 && g1 < 10), d0 = eng && g0 > 2 ? -X + 2 * X * g0 / 12 : -X, d1 = eng && g1 < 10 ? -X + 2 * X * g1 / 12 : X; if (d1 - d0 < 1.1) continue;
      m.at(mx, 0, mz, gx ? gx * PI / 2 : gz > 0 ? 0 : PI, () => {
        const breite = d1 - d0, felder = max(1, round(breite / 1.5)), dreh = gx > 0 || gz < 0 ? -1 : 1, l0 = dreh > 0 ? d0 : -d1, oben = max(L[n - 1][2].y1, L[n - 1][0] + 0.4);
        for (let k = 0; k < n; k++) {
          const [y, innenZ, , W] = L[k], breit = aussen - innenZ, von = k ? L[k - 1][0] : -BUILD_SLOPE, bis = min(y + 0.42, oben + 0.45), auf = max(0.13, T(max(0, y - 0.55)) - 0.012), ab = ABBAU + (1 - ABBAU_ZEIT) * (n - 1 - k) / n, S = (was, dt, nr, fn) => m._extra('geruest', { t: auf, was, nr, seite: seiten, etage: k, ende: ab + ABBAU_ZEIT * (0.6 - dt * 14), frei: 1, mode: 0 }, fn); // Rang siehe geruestfolge() in baurang.js, dt = Reihenfolge beim Abbau
          for (let i = 0; i <= felder; i++) { const x = l0 + breite * i / felder; S('stange', 0.004 * i / felder, i / felder, () => m.beam(x, von, aussen, x, bis, aussen, 0.065, STANGE)); S('riegel', 0.012, i / felder, () => m.beam(x, y - 0.035, innenZ - 0.03, x, y - 0.035, aussen + 0.05, 0.05, STANGE)); }
          S('laengs', 0.009, 0, () => m.beam(l0 - 0.06, y - 0.075, aussen + 0.04, l0 + breite + 0.06, y - 0.075, aussen + 0.04, 0.055, STANGE)); // kein Geländer: Die Leute steigen von außen über die Kante
          for (let i = 0; i < felder; i++) { const a = l0 + breite * i / felder, b = a + breite / felder; S('brett', 0.014 + 0.004 * i / felder, i / felder, () => { const zahl = max(2, round(breit / 0.16)), h = breit / zahl; for (let j = 0; j < zahl; j++) m.box((a + b) / 2, y - 0.01, innenZ + h * (j + 0.5), b - a - 0.02, 0.035, h - 0.015, BRETT); }); }
          decks.push({ x: mx, z: mz, gx, gz, y, X, d0, d1, s0: max(d0, W.s0), s1: min(d1, W.s1), innen: innenZ, aussen, auf, von: auf, bis: 1, k, seite: nr, felder });
        }
      });
      // Liegt über dem Gerüst eine Wehrplatte, steigt er dorthin um und mauert Zinnen und Aufsatz von oben
      { const letztes = L[n - 1][0], oben = E.filter(e => e.platte && e.y1 > letztes + 0.05 && e.y1 < letztes + 2.4 && e.cx > K.x0 - 0.4 && e.cx < K.x1 + 0.4 && e.cz > K.z0 - 0.4 && e.cz < K.z1 + 0.4); const y = max(...oben.map(e => e.y1)); if (hoch > 3 && oben.length > 3 && y > L[n - 1][2].y1 - 0.4) {
        const P = oben.filter(e => e.y1 > y - 0.3), kante = max(...P.map(e => (gx ? (gx > 0 ? e.x1 : -e.x0) : gz > 0 ? e.z1 : -e.z0))) - rand, quer = min(max(...P.map(e => (gx ? e.z1 : e.x1))), -min(...P.map(e => (gx ? e.z0 : e.x0)))), tief = gx ? (P.reduce((a, e) => max(a, e.x1), -9) - P.reduce((a, e) => min(a, e.x0), 9)) / 2 : (P.reduce((a, e) => max(a, e.z1), -9) - P.reduce((a, e) => min(a, e.z0), 9)) / 2, A = kante - 0.36; let innen = max(A - 0.9, kante - tief + 0.1), s0 = 0.42 - quer, s1 = quer - 0.42;
        for (const e of E) { if (!MAUER.has(e.lay) || e.y0 > y + 0.4 || e.y1 < y + 0.5 || e.fl < 1.2 || e.platte || e.art === 'innen') continue; const a = (gx ? (gx > 0 ? e.x1 : -e.x0) : gz > 0 ? e.z1 : -e.z0) - rand, u = gx ? e.z0 : e.x0, v = gx ? e.z1 : e.x1, m0 = gx ? mz : mx; if (max(e.dx, e.dz) > 1.8 * quer) continue; if (u - m0 < 0.25 && v - m0 > -0.25) { if (a < A - 0.15) innen = max(innen, a + 0.05); } else if (a > A - 0.75) { if (u - m0 >= 0.25) s1 = min(s1, u - m0 - 0.15); else s0 = max(s0, v - m0 + 0.15); } }
        if (A - innen > 0.22 && s1 - s0 > 0.6) decks.push({ x: mx, z: mz, gx, gz, y, X: quer, s0, s1, innen, aussen: A, von: P.map(e => e.t).sort((a, b) => a - b)[floor(0.85 * (P.length - 1))] + 0.01, bis: 9, k: n, seite: nr, platte: 1, leiter: max(aussen, kante), kante, felder: 0 });
      } }
    }
  }
  return decks;
}

// ---------- Werkliste: was wann wo entsteht, für die Leute auf der Baustelle ----------
export const TEIL = 16; // Rang, Dauer, Mitte x y z, Kasten x0 x1 y0 y1 z0 z1, Art, Richtung nach draußen x y z, Fläche
export const ART = { REST: 0, GRUND: 1, STEIN: 2, PUTZ: 3, BRETT: 4, PFOSTEN: 5, HOLZ: 6, SPARREN: 7, DACH: 8, OEFFNUNG: 9, HAUSRAT: 10, ZAUN: 11, GIEBEL: 12 };
const ZELLE = 0.2, RAND = 1.6;
const PUTZ = new Set([LAY.PLASTER]), MAUER = new Set([LAY.PLAIN, LAY.ASHLAR, LAY.RUBBLE, LAY.BRICK, LAY.ROCK, LAY.COBBLE]), HOLZ = new Set([LAY.TIMBER, LAY.BARK, LAY.PLANKS, LAY.WICKER, LAY.SHINGLE]), DECKUNG = new Set([LAY.TILE, LAY.SLATE, LAY.THATCH, LAY.SHINGLE]);
function art(e, richten) {
  if (e.gewerk === 'boden' || e.gewerk === 'fundament' || e.gewerk === 'huegel') return ART.GRUND; if (e.gewerk === 'oeffnung') return ART.OEFFNUNG; if (e.art === 'sparren') return ART.SPARREN; if (e.art === 'giebel') return ART.GIEBEL; if (e.art === 'ziegel' && DECKUNG.has(e.lay)) return ART.DACH;
  if (e.lay === LAY.LEAF || e.lay === LAY.METAL || e.lay === LAY.EMBER || e.lay === LAY.GLOW || e.lay === LAY.CLOTH || e.lay === LAY.SOIL) return ART.REST; if (e.gewerk === 'hausrat') return ART.HAUSRAT; if (e.gewerk === 'zaun') return ART.ZAUN;
  if (e.mode === richten) return ART.PFOSTEN; if (MAUER.has(e.lay)) return ART.STEIN; if (PUTZ.has(e.lay)) return ART.PUTZ; if (HOLZ.has(e.lay)) return e.gewerk === 'wand' || e.lay === LAY.PLANKS ? ART.BRETT : ART.HOLZ; return ART.REST;
}
// A = die geordneten Teile, m = Netz dazu. raster: ab welchem Rang steht in dieser Zelle etwas auf Körperhöhe (9 = nie)
// koerper: In einen Baukörper stellt sich niemand mehr, sobald seine Mauern wachsen, sonst käme er nicht mehr heraus und nie aufs Gerüst
export function werkliste(m, A, decks, w, d, richten, koerper = []) {
  const L = A.filter(e => e.t >= 0 && !e.frei && e.tri?.length && e.art !== 'innen' && e.art !== 'decke' && e.art !== 'boden' && e.art !== 'untersicht'), T = new Float32Array(L.length * TEIL);
  L.forEach((e, i) => { const n = e.n || [e.nx, 0, e.nz], l = hypot(...n) || 1; T.set([e.t, e.d || 0, e.cx, e.cy, e.cz, e.x0, e.x1, e.y0, e.y1, e.z0, e.z1, art(e, richten), n[0] / l, n[1] / l, n[2] / l, e.fl], i * TEIL); });
  const x0 = -w / 2 - RAND, z0 = -d / 2 - RAND, n = ceil((w + 2 * RAND) / ZELLE), k = ceil((d + 2 * RAND) / ZELLE), R = new Float32Array(n * k).fill(9), P = m.pos;
  for (const e of L) { if (e.y0 > 0.92 || e.y1 < 0.16 || e.lay === LAY.LEAF && e.y1 < 0.5) continue; for (const t of e.tri) {
    const o = t * 9, ya = min(P[o + 1], P[o + 4], P[o + 7]), yb = max(P[o + 1], P[o + 4], P[o + 7]); if (ya > 0.92 || yb < 0.16) continue; const lang = max(hypot(P[o + 3] - P[o], P[o + 5] - P[o + 2]), hypot(P[o + 6] - P[o], P[o + 8] - P[o + 2]), hypot(P[o + 6] - P[o + 3], P[o + 8] - P[o + 5])), s = min(40, max(1, ceil(lang / 0.14)));
    for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const a = i / s, b = j / s, c = 1 - a - b, y = P[o + 1] * c + P[o + 4] * a + P[o + 7] * b; if (y > 0.95 || y < 0.1) continue; const u = floor((P[o] * c + P[o + 3] * a + P[o + 6] * b - x0) / ZELLE), v = floor((P[o + 2] * c + P[o + 5] * a + P[o + 8] * b - z0) / ZELLE); if (u >= 0 && v >= 0 && u < n && v < k && e.t < R[v * n + u]) R[v * n + u] = e.t; }
  } }
  for (const K of koerper) { if (K.y1 < 1.2 || K.zelt) continue; for (let v = 0; v < k; v++) for (let u = 0; u < n; u++) { const x = x0 + (u + 0.5) * ZELLE, z = z0 + (v + 0.5) * ZELLE; if (x > K.x0 && x < K.x1 && z > K.z0 && z < K.z1) R[v * n + u] = min(R[v * n + u], 0.125); } }
  return { teile: T, raster: { x0, z0, n, k, zelle: ZELLE, t: R }, decks };
}
