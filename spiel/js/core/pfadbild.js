// Aus den Spuren im Boden (w.pfad) wird das Bild der Trampelpfade. Leute gehen selten genau dieselbe Kachel, ein Pfad soll aber schmal bleiben und die Wiese daneben grün: Voll zählt nur der Grat, also die Kachel, neben der deutlich weniger ausgetreten ist. Auf einem Platz, über den alle kreuz und quer gehen, liegt das Gras, nur seine Wege sind nackt.
// Schräge Pfade bekommen in den Zwickeln etwas dazu, sonst lägen die Kacheln da wie auf einem Schachbrett. Rein, in Node testbar.
// Dazu das Wegenetz des Dorfs (netz): von jeder Tür zur nächsten Straße oder zum nächsten Weg eines Nachbarn. Wo es liegt, folgt aus den Bauten. Ob man es sieht, entscheiden die Spuren: Wer die Haustür benutzt, geht mal links, mal rechts an der Pfütze vorbei, erst zusammen ist das ein Weg.
import { TER } from '../data/terrain.js';
import { hash2 } from './rng.js';
const { min, max, floor } = Math;
// Tiefe → Deckung im Pfadkanal des Bodens: unter 32 nichts, 50 zertretenes Gras, 80 (jede Minute einer) Erde mit Halmen, ab 130 nackt. Bleibt unter der Straße (228)
const KURVE = [[32, 0], [50, 62], [80, 138], [130, 190], [180, 208], [250, 220]], AB = KURVE[0][0], TAFEL = Uint8Array.from({ length: 256 }, (_, v) => { if (v <= AB) return 0; for (let k = 1; k < KURVE.length; k++) { const [a, p] = KURVE[k - 1], [b, q] = KURVE[k]; if (v <= b) return p + (q - p) * (v - a) / (b - a); } return 220; });
export const PLATZ = 0.15, SAUM = 0.3; // so viel bleibt von einer Kachel, die kein Grat ist, und so viel bekommt die Wiese neben einem Weg: niedergetretenes, helles Gras
// Ein Fleck in der Wiese, der nirgends hinführt, liest sich nicht als Weg, sondern als Fehler. Was weder an Straße, Tür noch Wegenetz hängt, verblasst: bis zu KLEIN Kacheln fast ganz, bei doppelt so vielen nicht mehr. Bis zur Schwelle ändert sich nichts, dahinter bleibt nur REST vom Überschuss
// Nachgesehen wird zweimal. GRAS: hängt nicht einmal über zertretenes Gras irgendwo an. ERDE: Von hier an sieht man nackten Boden, und für das Auge hängt er nur Kante an Kante zusammen, über Eck liegt Gras dazwischen
const GRAS = 64, ERDE = 105, KLEIN = 8, REST = 0.12;
function verblasse(aus, L, N, ab, nachbarn, am) {
  const da = new Uint8Array(N * N); for (const i of L) if (aus[i] > ab && !da[i]) {
    const Q = [i]; let an = false; da[i] = 1; for (let k = 0; k < Q.length; k++) { an ||= am(Q[k]); for (const d of nachbarn) { const j = Q[k] + d; if (aus[j] > ab && !da[j]) { da[j] = 1; Q.push(j); } } }
    if (!an && Q.length < 2 * KLEIN) { const f = min(1, 2 - Q.length / KLEIN) * (1 - REST); for (const j of Q) aus[j] = ab + (aus[j] - ab) * (1 - f); }
  }
}
// aus: Uint8Array N x N, wird gefüllt. wege: Linien aus netz(), jede eine Liste von Kacheln. sperr(i): hier liegt kein Pfad (Haus, Mauer). fest(i): Straße oder Tür, ohne Angabe bleiben lose Flecken, wie sie sind
export function pfadbild(P, N, aus = new Uint8Array(N * N), sperr = () => false, wege = [], fest = null) {
  aus.fill(0); const L = [], A = [1, N, N + 1, N - 1];
  for (let i = 2 * N + 2; i < N * (N - 2) - 2; i++) {
    const v = P[i]; if (v <= AB || sperr(i)) continue; let k = 0; // Grat: quer zu einer der vier Richtungen fällt es nach beiden Seiten ab, gemessen eine und zwei Kacheln weit
    for (const d of A) { const q = (v - (P[i - d] + P[i + d]) / 2) / v, r = (v - (P[i - 2 * d] + P[i + 2 * d]) / 2) / v; k = max(k, q * 0.6 + r * 0.4); }
    k = min(1, max(0, (k - 0.12) / 0.33)); const h = TAFEL[v] * (PLATZ + (1 - PLATZ) * k * k * (3 - 2 * k)); if (h >= 1) { aus[i] = h; L.push(i); }
  }
  // Die Wege von den Türen: gezählt wird, was quer dazu auf fünf Kacheln Breite gegangen wurde, zur Hälfte an dieser Stelle, zur Hälfte im Mittel des ganzen Wegs. So reißt er nicht ab
  for (const W of wege) {
    const S = W.map((i, k) => { const a = W[max(k - 1, 0)], b = W[min(k + 1, W.length - 1)], x = b % N - a % N, z = floor(b / N) - floor(a / N), d = Math.abs(x) > 2 * Math.abs(z) || !z ? N : Math.abs(z) > 2 * Math.abs(x) || !x ? 1 : x * z > 0 ? N - 1 : N + 1; return P[i] + P[i - d] + P[i + d] + (((P[i - 2 * d] || 0) + (P[i + 2 * d] || 0)) >> 1); }), m = S.reduce((a, b) => a + min(b, 200), 0) / (S.length || 1);
    W.forEach((i, k) => { const h = TAFEL[min(250, floor((min(S[k], 200) + m) / 2))]; if (h < 1 || sperr(i)) return; if (!aus[i]) L.push(i); if (aus[i] < h) aus[i] = h; });
  }
  const U = [1, -1, N, -N, N + 1, N - 1, 1 - N, -N - 1], netz = new Set(fest ? wege.flat() : []), am = i => netz.has(i) || fest(i) || U.some(d => fest(i + d)); if (fest) verblasse(aus, L, N, GRAS, U, am);
  const vor = L.map(i => aus[i]); L.forEach((i, n) => { for (const d of [N + 1, N - 1]) { const b = P[i + d] > AB || wege.length ? aus[i + d] : 0, h = min(vor[n], b) * 0.6; if (h > 40) for (const z of [i + N, i + d - N]) if (aus[z] < h && !sperr(z)) aus[z] = h; } });
  if (fest) { verblasse(aus, L, N, ERDE, U.slice(0, 4), am); L.forEach((i, n) => { vor[n] = min(vor[n], aus[i]); }); }
  L.forEach((i, n) => { const h = vor[n] * SAUM; if (vor[n] > 100) for (const d of A) for (const z of [i + d, i - d]) if (aus[z] < h && !sperr(z)) aus[z] = h; });
  return aus;
}

// ---------- Das Wegenetz des Dorfs ----------
// Günstigster Weg von jeder Tür, die ältesten Bauten zuerst. Ziel ist, was schon Weg ist: Straße, Burgtür oder ein früher gelegter Weg. Der Boden ist nicht überall gleich gut, deshalb schwingt der Weg leicht.
// B: Bauten der Burg, tuer(b) → [x, z], meide: Set der Kacheln, auf denen etwas steht (Beet, Holzstoß). In Häppchen (yield) von rund hundert Kacheln. Rückgabe: Liste von Kachellisten
const R = 20, DX = [1, 0, -1, 0, 1, -1, -1, 1], DZ = [0, 1, 0, -1, 1, 1, -1, -1];
export function* netz(w, pl, meide = new Set()) {
  const N = w.N, B = w.blds.filter(b => b.pl === pl && b.prog >= 1 && !b.gone && !b.att && w.door && b.w * b.d > 3 && (b.t === 'keep' || !b.gate)).sort((a, b) => (b.t === 'keep') - (a.t === 'keep') || a.id - b.id), weg = new Set(), L = [], S = 2 * R + 1, D = new Uint16Array(S * S), V = new Int8Array(S * S);
  for (const b of B) {
    const [tx, tz] = w.door(b); if (!w.inside(tx, tz, 2)) continue; const x0 = floor(tx) - R, z0 = floor(tz) - R, von = w.idx(tx, tz); if (b.t === 'keep') { weg.add(von); continue; }
    D.fill(65535); const E = Array.from({ length: 64 }, () => []), z = i => (floor(i / S) + z0) * N + i % S + x0; let ziel = -1, offen = 1, n = 0; D[R * S + R] = 0; V[R * S + R] = -1; E[0].push(R * S + R);
    for (let c = 0; offen > 0 && ziel < 0; c++) { if (n > 90) { n = 0; yield; } const Q = E[c & 63]; for (let k = 0; k < Q.length && ziel < 0; k++) {
      const i = Q[k]; offen--; if (D[i] !== c) continue; n++; const g = z(i); if (weg.has(g) || w.map.ter[g] === TER.DIRT) { ziel = i; break; } const x = i % S, y = floor(i / S);
      for (let d = 0; d < 8; d++) { const X = x + DX[d], Z = y + DZ[d]; if (X < 0 || Z < 0 || X >= S || Z >= S || !w.inside(X + x0, Z + z0, 2)) continue; const j = Z * S + X, h = z(j); if (!w.nav.pass(h, pl) || (w.occ[h] && !weg.has(h)) || (d > 3 && (w.occ[z(y * S + X)] || w.occ[z(Z * S + x)]))) continue;
        let p = (d < 4 ? 10 : 14) + floor(hash2((X + x0) >> 1, (Z + z0) >> 1, 41) * 7); if (w.occ[h - 1] || w.occ[h + 1] || w.occ[h - N] || w.occ[h + N]) p += 5; if (w.treeAt[h] >= 0) p += 20; if (meide.has(h)) p += 24; if (c + p < D[j]) { D[j] = c + p; V[j] = d; E[(c + p) & 63].push(j); offen++; } }
    } Q.length = 0; }
    if (ziel >= 0) { const W = []; for (let i = ziel; ; ) { W.push(z(i)); const d = V[i]; if (d < 0) break; i -= DZ[d] * S + DX[d]; } if (W.length > 1) { for (const i of W) weg.add(i); L.push(W); } } yield;
  } return L;
}

// Generative Anfangspfade aus den wirklichen Gehwegen zwischen Hauptburg, Lagern und Dorfbetrieben (ohne handgezeichnete Straßen)
export function pfadeVorlegen(w, pl) {
  if (!w.pfad || !w.nav || !w.door) return 0;
  const it = netz(w, pl); let r; do r = it.next(); while (!r.done);
  const HUBS = new Set(['keep', 'stock', 'granary', 'chapel', 'church', 'minster', 'market', 'inn']);
  const B = w.blds.filter(b => b.pl === pl && b.prog >= 1 && !b.gone && !b.att && b.w * b.d > 3);
  const hubs = B.filter(b => HUBS.has(b.t));
  const keep = w.bld(w.pl[pl]?.keep);
  const spur = (i, k) => {
    if (i < 0 || i >= w.pfad.length || w.occ[i] || w.wk[i] || !w.nav.pass(i, pl)) return;
    w.pfad[i] = min(160, w.pfad[i] + k);
  };
  let gesetzt = 0;
  for (const W of r.value || []) for (const i of W) { const a = w.pfad[i]; spur(i, 74); if (w.pfad[i] > a) gesetzt++; }
  for (const b of B) {
    const [tx, tz] = w.door(b); const von = w.idx(tx, tz); spur(von, 46);
    if (b.t === 'keep') continue;
    const ziele = keep ? [keep] : [];
    let best = null, bd = 36;
    for (const h of hubs) { if (h === b || h === keep) continue; const d = Math.hypot(h.cx - b.cx, h.cz - b.cz); if (d < bd) { bd = d; best = h; } }
    if (best) ziele.push(best);
    for (const z of ziele) {
      const [hx, hz] = w.door(z), P = w.nav.find(von, w.idx(hx, hz), pl, { raw: true });
      if (P) for (const i of P) spur(i, z === keep ? 34 : 26);
    }
  }
  return gesetzt;
}
