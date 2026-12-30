// Das Bohlwerk: So wird jede Bresche geflickt. Schwelle auf den Rest des Schutts, Ständer davor, Eichenbalken Lage um Lage, Streben, dahinter Schutt angefüllt. Am Ende ist die Lücke dicht.
// Dieselben Stücke stehen fertig im Mauerblock (walls.js) und wachsen auf der Baustelle: Jedes bekommt über b.stueck() seine Zeit und seinen Weg mit (mauer-bau.js bewegt sie). So springt beim Fertigwerden nichts.
// Rahmen einer Kachel: s längs der Mauer nach rechts (von außen gesehen), q nach außen, beides ab der Kachelmitte. Wer wann was tut, steht in js/sim/flickwerk.js
import { hash2 } from '../core/rng.js';
import { LAY } from './textures.js';
import { lin } from './kit.js';
import { TEIL, FUELLEN, RX, RZ, ZUEGE, HUB, LEGEN, zugzeit, KERBE, SCHULTER, STREBE, STREBE_S } from '../sim/flickwerk.js';

const { abs, min, max, round, floor, sin, cos, sqrt, PI } = Math,  LAGE = 0.23, OUTER = 2, VORRAT = [-0.50, -0.71], MITTE = (VORRAT[0] + VORRAT[1]) / 2; // VORRAT: dort vor der Wand liegen die nächsten beiden Balken
export const EICHE = ['#a58a62', '#b0956c', '#97794f', '#a98c5c', '#8c7350', '#b39a73'].map(lin), HIRN = lin('#c9ad7e'), ALT = ['#6d5b47', '#7b6a54'].map(lin), SEIL = lin('#a1906c');

// Handwerkszeug für Balken und Steine in einem Puffer von walls.js
export function zimmern(b, C) {
  const Q = new Float64Array(24), n = [0, 0, 0];
  const flaeche = (a, c, d, e) => { // vier Ecken, Vorderseite zeigt nach n
    const p = k => k * 3, A = p(a), B = p(c), D = p(d), F = p(e), ux = Q[D] - Q[A], uy = Q[D + 1] - Q[A + 1], uz = Q[D + 2] - Q[A + 2], vx = Q[F] - Q[B], vy = Q[F + 1] - Q[B + 1], vz = Q[F + 2] - Q[B + 2], vorn = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] > 0;
    vorn ? b.quad(Q[A], Q[A + 1], Q[A + 2], Q[B], Q[B + 1], Q[B + 2], Q[D], Q[D + 1], Q[D + 2], Q[F], Q[F + 1], Q[F + 2]) : b.quad(Q[F], Q[F + 1], Q[F + 2], Q[D], Q[D + 1], Q[D + 2], Q[B], Q[B + 1], Q[B + 2], Q[A], Q[A + 1], Q[A + 2]);
  };
  // Behauener Balken von A nach B, halbe Höhe hb, halbe Breite hd. Quer liegt waagerecht, bei Ständern längs der Mauer
  const balken = (A, B, hb, hd, farbe, k = 1, roll = 0, kohle = 0, hirn = HIRN) => {
    let dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2]; const l = sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l; let ux, uy, uz; if (abs(dy) > 0.85) { ux = b.rx; uy = 0; uz = b.rz; const t = ux * dx + uz * dz; ux -= t * dx; uy -= t * dy; uz -= t * dz; } else { ux = dz; uy = 0; uz = -dx; } const m = 1 / sqrt(ux * ux + uy * uy + uz * uz); ux *= m; uy *= m; uz *= m; let vx = uy * dz - uz * dy, vy = uz * dx - ux * dz, vz = ux * dy - uy * dx; if (vy < 0 || (abs(dy) > 0.85 && vx * b.nx + vz * b.nz < 0)) { vx = -vx; vy = -vy; vz = -vz; }
    if (roll) { const c = cos(roll), s = sin(roll), X = ux * c + vx * s, Y = uy * c + vy * s, Z = uz * c + vz * s; vx = vx * c - ux * s; vy = vy * c - uy * s; vz = vz * c - uz * s; ux = X; uy = Y; uz = Z; }
    for (let e = 0, o = 0; e < 2; e++) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const P = e ? B : A; Q[o++] = P[0] + ux * hd * i + vx * hb * j; Q[o++] = P[1] + uy * hd * i + vy * hb * j; Q[o++] = P[2] + uz * hd * i + vz * hb * j; }
    const g = b.grain; b.grain = abs(dy) > 0.7 ? 1 : abs(dx) > abs(dz) ? 0 : 2; b.col(farbe, LAY.TIMBER, C.char).k(k * 0.92, k * 0.92, k * 1.04, k * 1.04).m(kohle, kohle, kohle * 0.7, kohle * 0.7);
    n[0] = vx; n[1] = vy; n[2] = vz; flaeche(3, 2, 6, 7); n[0] = -vx; n[1] = -vy; n[2] = -vz; flaeche(0, 1, 5, 4); n[0] = ux; n[1] = uy; n[2] = uz; flaeche(1, 2, 6, 5); n[0] = -ux; n[1] = -uy; n[2] = -uz; flaeche(0, 3, 7, 4);
    b.grain = -1; b.col(kohle > 0.5 ? C.char : hirn, LAY.TIMBER).k(k); n[0] = dx; n[1] = dy; n[2] = dz; flaeche(4, 5, 6, 7); n[0] = -dx; n[1] = -dy; n[2] = -dz; flaeche(0, 1, 2, 3); b.grain = g; b.m(0);
  };
  return { balken };
}
// Weltrichtung eines Versatzes [s, q, y] an der gerade gezeichneten Kachel, auch auf der geschwungenen Linie
const LR = [0, 0, 0, 0];
export function rahmen(b, x, z) {
  const n = [b.nx, b.nz], ort = (X, Z) => { if (!b.linie) return [X, Z]; b.linie.lege(X, Z, LR); return [LR[0], LR[1]]; }; let r = [b.rx, b.rz]; if (b.linie) { const c = ort(x, z), a = ort(x + b.rx * 0.2, z + b.rz * 0.2), e = ort(x + b.nx * 0.2, z + b.nz * 0.2); r = [(a[0] - c[0]) * 5, (a[1] - c[1]) * 5]; n[0] = (e[0] - c[0]) * 5; n[1] = (e[1] - c[1]) * 5; }
  return { ort, von: (s, q, y) => [r[0] * s + n[0] * q, y, r[1] * s + n[1] * q], achse: Math.atan2(r[0], r[1]) };
}

export function bohlwerk({ C, DX, DZ }) {
  let b, V, x, z, cx, cz, R, H, P0, sinn = 1; // sinn: zählt s hier so herum wie in flickwerk.js (1) oder andersherum (-1)?
  const h = e => hash2(x * 3 + 1, z * 5 + 2, 851 + e), P = (s, q, y) => [cx + b.rx * s + b.nx * q, y, cz + b.rz * s + b.nz * q], G = (s, q) => V.ground(cx + b.rx * s + b.nx * q, cz + b.rz * s + b.nz * q);
  // Stück ab t (Dauer dt), kommt aus [s, q, y]. art 0 erst hoch, dann hinein · 1 fällt · 2 beides zugleich · 3 der Ständer (aufrecht() in flickwerk.js). kipp = Winkel um die Mauerachse am Fuß [s, q, y], weg = ab dann wieder fort
  const ab = (t, dt, art, s, q, y, kipp = 0, fuss = null, weg = 99) => { if (!b.marken) return; const f = fuss ? P(...fuss) : [cx, 0, cz], o = R.ort(f[0], f[2]); const alt = b.altbau?.(t, weg); b.stueck({ t, dt, art, weg, von: R.von(s, q, y), kipp, fuss: [o[0], f[1], o[1]], achse: R.achse, ...alt, ...(alt?.ab ? { von: R.von(0.25, 0, -1.7), kipp: 0 } : {}) }); }; // ab: Strebe und Pflöcke gehen beim Zumauern an der Wand hinab, nicht nach vorn in die Leute
  const stein = (s, q, y, r, e, tief = 0) => { const f = h(e); b.col(f < 0.42 ? C.stone : f < 0.7 ? C.core : f < 0.86 ? C.warm : C.plinth, LAY.PLAIN).k(0.8 + 0.3 * h(e + 1)).a(0.62, 1).m(0); b.stone(...P(s, q, y - tief), r * 1.35, r * 0.82, r, h(e + 2) * 6.3, 0.5 * (h(e + 3) - 0.5)); };

  // So weit muss ein Balken in die alte Mauer, damit nichts offen bleibt. Ihre Bruchkante steigt in drei Stufen an (reiss() in bresche-mauer.js), oben liegt sie weiter zurück
  const bruch = (m, y) => { const u = m.niedrig ? 0.6 : 1.1, dh = max(0.2, (m.hoch - m.unten - u) / 3), k = max(0, min(3, floor((m.hoch - y - 0.14) / dh))); return y > m.hoch - 0.1 ? 0.62 : [1.16, 0.9, 0.62, 0.34][k]; };

  // Eine Wandfläche von s = -l bis r. y0 Boden, n Lagen, voll = mit Ständer, Strebe und Anfüllung (sonst nur der Winkel an einer Ecke)
  function feld(l, r, y0, T, st, voll, e0) {
    const n = max(4, round((T - y0 - 0.2) / LAGE)), lh = (T - y0 - 0.2) / n, lang = (seite, hoehe, y, j) => (seite.wand ? bruch(seite, y) : seite.bau ? seite.l + (j & 1 ? 0.16 : -0.16) * hoehe : seite.l - 0.05 * h(e0 + j + hoehe * 7)), kn = 0.92 + 0.12 * h(e0), hub = (zugzeit(1) - zugzeit(0)) * HUB, zug = j => min(ZUEGE - 1, floor(j / max(2, n / ZUEGE)));
    ab(TEIL.raeumen, 0.045, 2, 0, voll ? -0.5 : -0.2, 0.12); b.a(0.6, 0.95); H.balken(P(-lang(l, -1, y0, 0), 0.03, y0 + 0.1), P(lang(r, 1, y0, 0), 0.03, y0 + 0.1), 0.115, 0.17, ALT[e0 & 1], kn);
    // Der Ständer steht außen in der Kerbe der Schwelle und ragt über die Wand: Über seinen Kopf läuft das Seil. Er kommt auf der Schulter des Trägers und wird von innen aufgerichtet
    const f0 = h(e0 + 10), hoch = T + (voll ? 0.34 + 0.05 * f0 : 0.1 + 0.2 * f0), sS = voll ? 0 : r.l > 0.3 ? 0.3 : -0.3, yS = min(G(sS, KERBE), y0 + 0.1) - 0.12, neig = st > 1 ? 0.1 * (h(e0 + 12) - 0.4) * st : 0; if (b.marken) { voll ? ab(TEIL.richten, TEIL.staender - 0.015 - TEIL.richten, 3, 0, 0, G(sS, -SCHULTER) + 0.87 - yS, -PI / 2, [sS, KERBE, yS]) : ab(TEIL.richten, 0.09, 2, 0, -0.1, 0, -0.5, [sS, KERBE, yS]); }
    b.a(0.6, 1); H.balken(P(sS, KERBE, yS), P(sS + neig, KERBE + neig * 0.6, st === 3 && h(e0 + 14) < 0.6 ? yS + (hoch - yS) * 0.55 : hoch), 0.082, 0.092, EICHE[floor(h(e0 + 16) * 6)], kn, 0, st > 1 ? 0.35 * f0 : 0);
    const g = G(0, -0.6); if (voll && b.plan) Object.assign(b.plan, { y0, T, lh, n, g, hoch, haken: [], ort: P0, sinn, s: STREBE_S * sinn });
    for (let j = 0; j < n; j++) {
      const y = y0 + 0.2 + lh * (j + 0.5), oben = n - 1 - j, f = h(e0 + 30 + j), a = lang(l, -1, y, j), c = lang(r, 1, y, j), d = 0.05 + 0.028 * (h(e0 + 50 + j) - 0.5), kohle = st > 1 && oben < st * 2 ? 0.55 * h(e0 + 70 + j) : 0, weg = st === 1 ? oben === 0 : st === 2 ? oben < 3 : st === 3 ? oben < 5 || f < 0.12 : false;
      const farbe = f < 0.16 ? ALT[j & 1] : EICHE[floor(h(e0 + 90 + j) * 6)], k = kn * (0.86 + 0.24 * h(e0 + 110 + j)), schief = 0.018 * (h(e0 + 130 + j) - 0.5), z = zug(j), zweit = j > 0 && zug(j - 1) === z, vq = VORRAT[zweit ? 1 : 0]; if (voll && b.plan) b.plan.haken[z] = y; // Je zwei Lagen gehen zusammen hoch, vom Boden vor der Wand bis an ihren Platz
      voll ? ab(zugzeit(z), hub, 0, 0, vq - d, g + 0.11 - y) : ab(zugzeit(z) + hub * 0.4, hub * 0.6, 2, 0, -0.16, 0); b.a(0.78, 0.98);
      if (weg) { // gebrochen: ein Stumpf bleibt an der einen oder anderen Seite, das Ende gesplittert, ein Stück liegt davor
        const lk = h(e0 + 150 + j) < 0.5, m = (a + c) * (0.2 + 0.32 * h(e0 + 170 + j)) * (st === 3 ? 0.8 : 1), s0 = lk ? -a : c, s1 = lk ? -a + m : c - m, sk = lk ? 1 : -1; if (oben > 0 || st < 2) { H.balken(P(s0, d, y), P(s1, d, y - 0.03), lh / 2, 0.115, farbe, k, 0, kohle); for (let q = 0; q < 3; q++) { const u = 0.1 + 0.16 * h(e0 + 190 + j * 3 + q); H.balken(P(s1 - sk * 0.03, d + 0.06 * (q - 1), y - 0.02), P(s1 + sk * u, d + 0.07 * (q - 1), y - 0.02 + 0.09 * (h(e0 + 200 + q + j) - 0.6)), 0.03, 0.022, HIRN, 1); } }
        if (oben < 3 && voll) { const w = 3 * h(e0 + 210 + j), s = 0.5 * (h(e0 + 215 + j) - 0.5), q = 0.62 + 0.24 * oben, u = 0.3 + 0.14 * h(e0 + 220 + j), g = G(s, q) + 0.1; H.balken(P(s - cos(w) * u, q - sin(w) * u * 0.5, g), P(s + cos(w) * u, q + sin(w) * u * 0.5, g + 0.05), 0.1, 0.1, farbe, k * 0.9, 0.4, kohle); }
        continue;
      }
      H.balken(P(-a, d, y - schief), P(c, d, y + schief), lh / 2 + 0.004, 0.115 + 0.012 * f, farbe, k, 0, kohle);
      if (voll && st < 3 && j % 2 === 0) { b.col(C.char, LAY.TIMBER).k(1.5).a(1).m(0); b.fb(sS - 0.02, sS + 0.02, y - 0.02, y + 0.02, d + 0.115 - 0.5, 0.36 - 0.5, 1 | 4 | 8 | 16 | 32); } // Holznagel durch den Ständer
    }
    if (!voll) return;
    // Zwei Balken liegen immer schon bereit. Der letzte Aufzug nimmt sie mit
    if (b.marken) VORRAT.forEach((q, k) => { ab(LEGEN[0] + k * (LEGEN[1] - LEGEN[0]) / 2, (LEGEN[1] - LEGEN[0]) * 0.48, 2, 0, -0.18, 0.42, 0, null, k && n % 2 ? zugzeit(zug(n - 2)) : zugzeit(zug(n - 1))); b.a(0.62, 0.95); H.balken(P(-0.56, q, g + 0.11), P(0.56, q, g + 0.115), lh / 2, 0.115, EICHE[floor(h(e0 + 240 + k) * 6)], kn); });
    // Innen: eine Strebe auf Pflöcken, die Spitze mit einem Brett gegen die Wand, oben mit Seil verzurrt. Erst liegt sie da, dann wird sie hochgedrückt
    const ss = STREBE_S * sinn, fuss = -1.05, gf = G(ss, fuss), top = y0 + (T - y0) * 0.72, q1 = -0.17, tau = Math.atan2(top - gf, q1 - fuss), farbe = EICHE[floor(h(e0 + 236) * 6)]; if (st === 3 && h(e0 + 238) < 0.5) return; b.a(0.6, 1);
    ab(TEIL.balken, (TEIL.streben - TEIL.balken) * 0.92, 2, 0, fuss + STREBE + 0.92 > 0 ? -(STREBE + 0.92 + fuss) : 0, 0.06, tau, [ss, fuss, gf]); H.balken(P(ss, fuss, gf - 0.03), P(ss, q1, top), 0.066, 0.066, farbe, kn); H.balken(P(ss, -0.105, top - 0.34), P(ss, -0.105, top + 0.2), 0.036, 0.10, EICHE[floor(h(e0 + 234) * 6)], kn * 0.95);
    if (b.plan) b.plan.strebe = { l: Math.hypot(top - gf, q1 - fuss), tau, gf, fuss };
    ab(TEIL.streben - 0.012, 0.02, 1, 0, 0, 0.12); H.balken(P(ss, fuss - 0.1, gf - 0.15), P(ss, fuss - 0.05, gf + 0.2), 0.04, 0.04, ALT[1], 1);
    ab(TEIL.streben + 0.01, 0.03, 2, 0, 0, 0.05); b.col(SEIL, LAY.WICKER).k(0.95).a(0.9); const y = T - lh * 0.9; if (st < 2) b.fb(sS - 0.115, sS + 0.115, y - 0.05, y + 0.05, -0.10 - 0.5, 0.365 - 0.5, 1 | 2 | 4 | 8 | 16 | 32);
  }
  // Dahinter angefüllt: Erde und Bruch bis auf Brusthöhe, vorn bleibt ein Saum aus Brocken liegen. Der Haufen wächst als Ganzes in die Höhe, die Brocken steigen mit ihm, keiner fliegt
  function fuellung(al, ar, y0, st) {
    const m = 4, F = [[-0.17, 0.86], [-0.42, 0.62], [-0.68, 0.3], [-0.98, -0.05]], a = -min(al, 0.56), c = min(ar, 0.56), hoch = (k, j) => { const s = a + (c - a) * k / m, rand = k === 0 || k === m; return G(s, F[j][0]) + F[j][1] * (rand ? 0.92 : 0.84 + 0.26 * hash2(x * 9 + k, z * 7 + j, 881)) - (j > 2 ? 0.03 : 0); };
    ab(FUELLEN, 0.145, 2, 0, -0.08, -0.9); b.w(0, 0, 0, 0); for (let j = 0; j < 3; j++) for (let k = 0; k < m; k++) { const s = q => a + (c - a) * q / m, p = (q, i) => P(s(q), F[i][0], hoch(q, i)); b.col(C.core, LAY.SOIL, C.earth).k(1.02 + 0.2 * hash2(x * 5 + k, z * 3 + j, 883)).a(j ? 0.95 : 0.7, j ? 0.9 : 0.66).m(0.25 + 0.2 * j, 0.25 + 0.2 * j, 0.2, 0.2); b.quad(...p(k + 1, j + 1), ...p(k, j + 1), ...p(k, j), ...p(k + 1, j)); } b.m(0);
    for (let q = 0; q < 17; q++) { const u = h(300 + q), s = a + 0.05 + (c - a - 0.1) * ((q * 0.618 + 0.3 * h(320 + q)) % 1), t = -0.2 - 0.7 * u, i = u < 0.33 ? 0 : u < 0.68 ? 1 : 2, f = (F[i][0] - t) / (F[i][0] - F[i + 1][0]), y = G(s, t) + F[i][1] + (F[i + 1][1] - F[i][1]) * f, r = 0.062 + 0.055 * h(340 + q); ab(FUELLEN + 0.001 + 0.02 * (q / 17), 0.143 - 0.02 * (q / 17), 2, 0, -0.08, -0.9); stein(s, t, y + r * 0.3, r, 380 + q * 4); }
    for (let q = 0; q < 6 + st * 2; q++) { const s = -0.5 + h(460 + q), t = 0.42 + 0.3 * h(470 + q), r = 0.05 + 0.05 * h(480 + q); ab(-1, 0.01, 1, 0, 0, 0); stein(s, t, G(s, t) + r * 0.4, r, 490 + q * 4); }
  }
  // front = Außenseite, L und Rr = { l Reichweite, wand: steckt in einer Steinmauer, hoch und unten: deren Oberkante und Fuß, bau: nächstes Feld }, quer = [Richtung, Seite] eines Winkels an einer Ecke
  return function zeichne(V_, b_, x_, z_, T, st, front, L, Rr, quer) {
    V = V_; b = b_; x = x_; z = z_; cx = x + 0.5; cz = z + 0.5; H = zimmern(b, C); b.warp = null; b.w(0, 0, 0, 0); b.m(0); b.grain = -1; b.frame(cx, cz, front); R = rahmen(b, cx, cz); const y0 = min(G(-0.5, 0), G(0, 0), G(0.5, 0), G(0, 0.2), G(0, -0.2)) - 0.03;
    { const X = cx, Z = cz, rx = b.rx, rz = b.rz, nx = b.nx, nz = b.nz; const li = b.linie, o = [0, 0, 0, 0]; P0 = (s, q, y) => { const x = X + rx * s + nx * q, z = Z + rz * s + nz * q; if (!li) return [x, y, z]; li.lege(x, z, o); return [o[0], y, o[1]]; }; const d = b.innen, v = R.von(1, 0, 0); sinn = d >= 0 && v[0] * RX[(d + 1) & 3] + v[2] * RZ[(d + 1) & 3] < 0 ? -1 : 1; } feld(L, Rr, y0, T, st, true, 0); fuellung(L.l, Rr.l, y0, st);
    if (quer) for (const [d, S] of quer) { b.frame(cx, cz, (d + 3) & 3); R = rahmen(b, cx, cz); feld({ l: 0.05 }, S, y0, T, st, false, 500); } // rechts von (d + 3) liegt d
    b.m(0); b.k(1); b.a(1); b.grain = -1; b.stueck?.(null);
  };
}
export const bauseite = (V, i, f, naht) => { // Außenseite im Rahmen des Zeichners: naht = 1 + Innenseite in der Welt. Auf der geschwungenen Linie liegt außen bei -z
  if (!(naht > 0 && naht < 5)) return -1; const d = naht - 1; if (!f) return (d + 2) & 3; f.S.lege(f.x + 0.5, f.z + 0.5, LR); return LR[2] * RX[d] + LR[3] * RZ[d] > 0 ? 0 : 2;
};
void OUTER;

// ---------- Wo ist was gerade? Dieselben Wege wie im Shader (mauer-bau.js), damit Seil und Hände am Holz bleiben ----------
const glatt = v => { v = max(0, min(1, v)); return v * v * (3 - 2 * v); };
// Aufzug bei Fortschritt p: z = der wievielte, e = Weg des Balkens 0 bis 1, zur = Weg des leeren Hakens zurück. y Höhe des oberen Balkens, q sein Abstand zur Achse (nach außen)
export function aufzug(plan, p) {
  const takt = zugzeit(1) - zugzeit(0), z = max(0, min(plan.haken.length - 1, floor((p - zugzeit(0)) / takt + 1e-6))), u = (p - zugzeit(z)) / takt, e = max(0, min(1, u / HUB)), zur = glatt((u - HUB) / (1 - HUB)), yS = plan.g + 0.11, rauf = glatt(e / 0.6), rein = glatt((e - 0.42) / 0.58);
  return { z, e, zur, y: yS + (plan.haken[z] - yS) * rauf, q: VORRAT[1] + (0.05 - VORRAT[1]) * rein, hy: zur > 0 ? plan.haken[z] + (yS - plan.haken[z]) * zur : yS + (plan.haken[z] - yS) * rauf, hq: zur > 0 ? 0.05 + (MITTE - 0.05) * min(1, zur * 2) : MITTE + (0.05 - MITTE) * rein };
}
// Die Strebe: Fuß, Neigung und die Stelle, an der einer sie hält (o nach innen, h über y0)
export function strebeLage(plan, e) { const { l, tau, gf, fuss } = plan.strebe, g = glatt(e), a = tau * g, q = fuss - (STREBE + 0.92 + fuss) * (1 - g), y = gf + 0.06 * (1 - g), r = min(l * 0.74, 0.80 / max(0.05, sin(a))); return { o: -(q + r * cos(a)), h: y + r * sin(a), a }; }
// Eine Last, die eben von der Schulter kommt und bis zum nächsten Handgriff auf dem Boden liegt. Zeit in Sekunden seit dem Ablegen
export function strebeLiegt(b, C, plan) {
  const H = zimmern(b, C), { l, gf, fuss } = plan.strebe, q = -(STREBE + 0.92), A = plan.ort(plan.s, q, gf + 0.06), B = plan.ort(plan.s, q + l, gf + 0.06); void fuss; b.linie = null; b.frame(A[0], A[2], 0); const dx = B[0] - A[0], dz = B[2] - A[2], m = Math.hypot(dx, dz) || 1; b.w(0, 0, 0, 0); b.m(0); b.a(0.6, 1);
  b.stueck({ t: 0, dt: 0.32, art: 1, weg: 1e6, von: [0, 0.78, 0], kipp: 0, fuss: A, achse: 0 }); H.balken([A[0] - dx / m * 0.02, A[1], A[2] - dz / m * 0.02], B, 0.066, 0.066, EICHE[2], 1); b.stueck(null); b.k(1); b.a(1); b.grain = -1;
}

// ---------- Der Bauplatz davor: Holzstapel und Schutthaufen ----------
// Zeiten: Der Stapel wächst von 0 bis 1 Stück um Stück, danach zählt die Uhr die geholten Hölzer. n Kacheln: obenauf die Ständer, darunter die Streben, unten Balken. Der Haufen wächst nur, wenn dort einer schaufelt oder abträgt
const SOCKEL = 15;
export function bauplatz(b, C, w, q, was, n = 3) {
  const H = zimmern(b, C), d = q.d, h = e => hash2(round(q.h?.[0] ?? 0) * 7 + e, round(q.h?.[1] ?? 0) * 5, 911), set = m => b.stueck({ t: -1, dt: 0.01, art: 1, weg: 1e6, von: [0, 0, 0], kipp: 0, fuss: [0, 0, 0], achse: 0, ...m }), G = (x, z) => w.hAt(x, z); b.linie = null; b.w(0, 0, 0, 0); b.m(0); b.grain = -1;
  if (was === 'holz') {
    b.frame(q.h[0], q.h[1], d); const P = (s, o, y) => [q.h[0] + b.rx * s + b.nx * o, y, q.h[1] + b.rz * s + b.nz * o], g = min(G(...q.h), G(P(0.7, 0, 0)[0], P(0.7, 0, 0)[2]), G(P(-0.7, 0, 0)[0], P(-0.7, 0, 0)[2])), L = [[4, 0.74, 0.088], [n, 0.92, 0.066], [n, 1.22, 0.080]], N = 4 + 2 * n; let k = 0, y = g + 0.075;
    for (const s of [-0.5, 0.5]) { set({ t: 0, dt: 0.12, von: [0, 0.1, 0] }); b.a(0.6, 0.9); H.balken(P(s, -0.36, g + 0.03), P(s, 0.36, g + 0.03), 0.045, 0.05, ALT[0], 0.95); }
    for (const [m, lang, r] of L) { y += r; for (let i = 0; i < m; i++, k++) { const f = h(k), o = (i - (m - 1) / 2) * (r * 2 + 0.018), a = lang * (0.97 + 0.05 * h(k + 20)), v = 0.08 * (h(k + 40) - 0.5); set({ t: 0.06 + 0.8 * k / N, dt: 0.13, von: [0, 0.2, 0], weg: 1 + (N - k) - 0.5 }); b.a(0.7 + 0.1 * (k / N), 1); H.balken(P(-a + v, o, y), P(a + v, o, y), r, r, f < 0.16 ? ALT[1] : EICHE[floor(h(k + 60) * 6)], 0.9 + 0.2 * h(k + 80), 0.05 * (f - 0.5)); } y += r + 0.004; }
  } else { // Ein Sockel liegt da, sobald der Bauplatz steht (0 bis 1). Danach zählt die Uhr die Brocken: Je Schaufel oder Trage kommen drei dazu, flach aus Schaufelhöhe
    const X = q.i % w.N + 0.5 - q.s[0], Z = ((q.i / w.N) | 0) + 0.5 - q.s[1], m = Math.hypot(X, Z) || 1; b.frame(q.s[0], q.s[1], d); let k = 0; for (const [n, weit, hoch] of [[14, 0.50, 0], [9, 0.36, 0.13], [5, 0.21, 0.27], [2, 0.07, 0.40]]) for (let i = 0; i < n; i++, k++) {
      const a = i * 2.4 + hoch * 9, u = sqrt((i + 0.5) / n), x = q.s[0] + cos(a) * u * weit * 1.06, z = q.s[1] + sin(a) * u * weit * 0.94, r = 0.075 + 0.05 * h(k + 100), f = h(k + 140);
      set(k < SOCKEL ? { t: 0.75 * k / SOCKEL, dt: 0.12, von: [0, 0.14, 0] } : { t: 1 + k - SOCKEL, dt: 1.6, von: [X / m * 0.5, 0.24, Z / m * 0.5] }); b.col(f < 0.4 ? C.stone : f < 0.7 ? C.core : f < 0.86 ? C.warm : C.plinth, LAY.PLAIN).k(0.82 + 0.3 * h(k + 160)).a(0.65, 1).m(0); b.stone(x, G(x, z) + hoch + r * 0.45, z, r * 1.35, r * 0.85, r, h(k + 180) * 6.3, 0.5 * (h(k + 200) - 0.5)); }
  } b.stueck(null); b.m(0); b.k(1); b.a(1);
}
